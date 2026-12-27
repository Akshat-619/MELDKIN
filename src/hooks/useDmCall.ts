import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  clearMyDmCallSignals,
  deleteDmCallSignalDoc,
  sendDmCallSignalDoc,
  startDmCallDoc,
  updateDmCallDoc,
  type DmCallMode,
  type DmCallStatus,
} from '../lib/meldkinDb';
import type { DepartmentId, UserProfile } from '../types/ecosystem';
import {
  SHARED_RTC_CONFIG,
  isInEmbeddedFrame,
  isPolicyBlockedError,
} from '../lib/webrtcConfig';

export interface DmCallRecord {
  id: string;
  convId: string;
  callerId: string;
  callerName: string;
  callerInitials: string;
  callerTone: string;
  callerAvatar?: string;
  calleeId: string;
  calleeName: string;
  calleeInitials: string;
  calleeTone: string;
  calleeAvatar?: string;
  mode: DmCallMode;
  status: DmCallStatus;
  callerVideoOn: boolean;
  callerMuted: boolean;
  callerScreenSharing: boolean;
  calleeVideoOn: boolean;
  calleeMuted: boolean;
  calleeScreenSharing: boolean;
  updatedAtMs: number;
}

export interface DmCallPeerTarget {
  convId: string;
  uid: string;
  name: string;
  initials: string;
  tone?: string;
  avatarUrl?: string;
  department: DepartmentId;
}

function sanitizeIceCandidate(candidate: RTCIceCandidate): Record<string, unknown> {
  const raw = candidate.toJSON() as Record<string, unknown>;
  const clean: Record<string, unknown> = {};
  Object.keys(raw).forEach((key) => {
    if (raw[key] !== undefined) clean[key] = raw[key];
  });
  return clean;
}

function describeMediaError(
  kind: 'microphone' | 'camera' | 'screen',
  err: unknown
): { message: string; isPolicy: boolean } {
  const name = err instanceof DOMException ? err.name : '';
  const msg = err instanceof Error ? err.message : '';
  const label = kind === 'microphone' ? 'Microphone' : kind === 'camera' ? 'Camera' : 'Screen sharing';
  const embedded = isInEmbeddedFrame();

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return { message: `${label} requires a secure HTTPS connection.`, isPolicy: false };
  }
  if (isPolicyBlockedError(err)) {
    return {
      message: `${label} is blocked inside this preview frame. Open this page in a full browser tab to grant access.`,
      isPolicy: true,
    };
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    if (embedded) {
      return {
        message: `${label} access was blocked by the embedded preview. Open this app in a full tab and allow access.`,
        isPolicy: true,
      };
    }
    return {
      message: `${label} permission denied. Allow access in your browser address bar and try again.`,
      isPolicy: false,
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return { message: `No ${kind === 'screen' ? 'display' : kind} detected on this device.`, isPolicy: false };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return { message: `${label} is already in use by another app or tab.`, isPolicy: false };
  }
  return {
    message: msg ? `Could not start ${label.toLowerCase()}: ${msg}` : `Could not start ${label.toLowerCase()}.`,
    isPolicy: embedded,
  };
}

function stopStreamTracks(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((t) => {
    try {
      t.stop();
    } catch {
      // ignore
    }
  });
}

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof (val as Timestamp).toMillis === 'function') return (val as Timestamp).toMillis();
  return 0;
}

function formatDurationShort(totalSecs: number): string {
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  if (m <= 0) return `${s}s`;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

// Gentle Web Audio API ringtone / dial tone generator
function startRingtone(kind: 'incoming' | 'outgoing'): () => void {
  let ctx: AudioContext | null = null;
  let timer: number | null = null;
  let stopped = false;

  const playPulse = () => {
    if (stopped) return;
    try {
      if (!ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      if (kind === 'incoming') {
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.16);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.48);
      } else {
        osc.frequency.setValueAtTime(425, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.025, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      }
    } catch {
      // Autoplay policies may silence ringtone before user gesture
    }
  };

  playPulse();
  timer = window.setInterval(playPulse, kind === 'incoming' ? 2200 : 2800);

  return () => {
    stopped = true;
    if (timer !== null) window.clearInterval(timer);
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  };
}

export function useDmCall(params: {
  uid: string | null;
  user: UserProfile;
  enabled: boolean;
  onNotify: (tone: 'success' | 'info' | 'error', msg: string) => void;
  onLogCallMessage?: (convId: string, recipientUid: string | null, department: DepartmentId, text: string) => void;
}) {
  const { uid, user, enabled, onNotify, onLogCallMessage } = params;

  const [incomingCall, setIncomingCall] = useState<DmCallRecord | null>(null);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<DmCallRecord | null>(null);
  const [minimized, setMinimized] = useState(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState>('new');
  const [mediaTick, setMediaTick] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [callSeconds, setCallSeconds] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaErrorIsPolicy, setMediaErrorIsPolicy] = useState(false);

  const activeCallIdRef = useRef<string | null>(null);
  const activeCallRef = useRef<DmCallRecord | null>(null);
  const callDeptRef = useRef<DepartmentId>('social');
  const callSecondsRef = useRef(0);
  const acceptedLoggedRef = useRef<string | null>(null);
  const callAcceptedAtRef = useRef<number>(0);

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<{ stream: MediaStream; trackKey: string } | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const makingOfferRef = useRef(false);
  const pendingNegotiateRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);
  const signalQueueRef = useRef<Promise<void>>(Promise.resolve());
  const processedSignalsRef = useRef<Set<string>>(new Set());
  const offerSentForCallRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  activeCallIdRef.current = activeCallId;
  activeCallRef.current = activeCall;
  callSecondsRef.current = callSeconds;

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setIsSpeaking(false);
    setAudioLevel(0);
  }, []);

  const startAudioMeter = useCallback(
    (stream: MediaStream) => {
      stopAudioMeter();
      const audioTrack = stream.getAudioTracks()[0];
      if (!audioTrack) return;
      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) sum += data[i];
          const avg = sum / data.length / 255;
          const active = audioTrack.enabled && audioTrack.readyState === 'live';
          setAudioLevel(active ? Math.min(1, avg * 3) : 0);
          setIsSpeaking(active && avg > 0.06);
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        // ignore audio meter errors
      }
    },
    [stopAudioMeter]
  );

  const cleanupMediaAndPc = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    stopAudioMeter();
    const pc = pcRef.current;
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        pc.onsignalingstatechange = null;
        pc.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    stopStreamTracks(screenStreamRef.current);
    stopStreamTracks(localStreamRef.current);
    screenStreamRef.current = null;
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    setScreenStream(null);
    setLocalStream(null);
    setRemoteStream(null);
    setConnectionState('new');
    setMicMuted(false);
    setCameraOn(false);
    setScreenSharing(false);
    setDeafened(false);
    setCallSeconds(0);
    setMediaError(null);
    setMediaErrorIsPolicy(false);
    pendingIceRef.current = [];
    makingOfferRef.current = false;
    pendingNegotiateRef.current = false;
    ignoreOfferRef.current = false;
    retryCountRef.current = 0;
    signalQueueRef.current = Promise.resolve();
    processedSignalsRef.current.clear();
    offerSentForCallRef.current = null;
    acceptedLoggedRef.current = null;
    callAcceptedAtRef.current = 0;
  }, [stopAudioMeter]);

  const attachOutgoingTracks = useCallback(async (pc: RTCPeerConnection, allowAdd: boolean) => {
    const audioTrack = localStreamRef.current?.getAudioTracks()[0] || null;
    const screenVideo = screenStreamRef.current?.getVideoTracks()[0] || null;
    const camVideo = localStreamRef.current?.getVideoTracks()[0] || null;
    const activeVideo = screenVideo || camVideo;

    const syncKind = async (
      kind: 'audio' | 'video',
      track: MediaStreamTrack | null,
      ownerStream: MediaStream | null
    ) => {
      if (!track) return;
      const transceiver = pc
        .getTransceivers()
        .find((t) => t.sender.track?.kind === kind || t.receiver.track?.kind === kind);
      if (transceiver) {
        await transceiver.sender.replaceTrack(track).catch(() => {});
        if (transceiver.direction === 'recvonly' || transceiver.direction === 'inactive') {
          transceiver.direction = 'sendrecv';
        }
      } else if (allowAdd && ownerStream) {
        pc.addTrack(track, ownerStream);
      }
    };

    await syncKind('audio', audioTrack, localStreamRef.current);
    const videoOwner = screenVideo ? screenStreamRef.current : localStreamRef.current;
    await syncKind('video', activeVideo, videoOwner);
  }, []);

  const getPeerUid = useCallback(
    (call: DmCallRecord | null) => {
      if (!call || !uid) return null;
      return call.callerId === uid ? call.calleeId : call.callerId;
    },
    [uid]
  );

  const negotiatePeer = useCallback(
    (pc: RTCPeerConnection, callId: string, peerUid: string, opts?: { iceRestart?: boolean }) => {
      if (!uid || pc.connectionState === 'closed') return;
      if (makingOfferRef.current || pc.signalingState !== 'stable') {
        pendingNegotiateRef.current = true;
        return;
      }
      makingOfferRef.current = true;
      pendingNegotiateRef.current = false;
      pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
        ...(opts?.iceRestart ? { iceRestart: true } : {}),
      })
        .then((offer) => {
          if (pc.signalingState !== 'stable') return null;
          return pc.setLocalDescription(offer).then(() => offer);
        })
        .then((offer) => {
          if (!offer) return;
          return sendDmCallSignalDoc(callId, uid, peerUid, 'offer', {
            sdp: JSON.stringify(offer),
          });
        })
        .catch(() => {})
        .finally(() => {
          makingOfferRef.current = false;
          if (pendingNegotiateRef.current && pc.signalingState === 'stable' && pc.connectionState !== 'closed') {
            negotiatePeer(pc, callId, peerUid);
          }
        });
    },
    [uid]
  );

  const upsertTrack = useCallback(
    async (kind: 'audio' | 'video', track: MediaStreamTrack | null, ownerStream: MediaStream | null) => {
      const pc = pcRef.current;
      const call = activeCallRef.current;
      const peerUid = getPeerUid(call);
      if (!pc || !call || !peerUid) return;
      const transceiver = pc
        .getTransceivers()
        .find((t) => t.sender.track?.kind === kind || t.receiver.track?.kind === kind);
      if (transceiver) {
        await transceiver.sender.replaceTrack(track).catch(() => {});
        if (track && (transceiver.direction === 'recvonly' || transceiver.direction === 'inactive')) {
          transceiver.direction = 'sendrecv';
          negotiatePeer(pc, call.id, peerUid);
        } else if (track) {
          negotiatePeer(pc, call.id, peerUid);
        }
      } else if (track && ownerStream) {
        pc.addTrack(track, ownerStream);
        negotiatePeer(pc, call.id, peerUid);
      }
    },
    [getPeerUid, negotiatePeer]
  );

  const syncSelfFlags = useCallback(
    (patch: { videoOn?: boolean; muted?: boolean; screenSharing?: boolean }) => {
      const call = activeCallRef.current;
      if (!call || !uid) return;
      const isCaller = call.callerId === uid;
      const updates: Record<string, boolean> = {};
      if (patch.videoOn !== undefined) {
        updates[isCaller ? 'callerVideoOn' : 'calleeVideoOn'] = patch.videoOn;
      }
      if (patch.muted !== undefined) {
        updates[isCaller ? 'callerMuted' : 'calleeMuted'] = patch.muted;
      }
      if (patch.screenSharing !== undefined) {
        updates[isCaller ? 'callerScreenSharing' : 'calleeScreenSharing'] = patch.screenSharing;
      }
      if (Object.keys(updates).length > 0) {
        updateDmCallDoc(call.id, updates, { silent: true }).catch(() => {});
      }
    },
    [uid]
  );

  const createPc = useCallback(
    (callId: string, peerUid: string, isOfferer: boolean): RTCPeerConnection => {
      if (pcRef.current && pcRef.current.connectionState !== 'closed') return pcRef.current;

      const pc = new RTCPeerConnection(SHARED_RTC_CONFIG);
      pcRef.current = pc;
      setConnectionState(pc.connectionState || 'new');

      const scheduleIceRestart = () => {
        if (retryCountRef.current >= 3) return;
        retryCountRef.current += 1;
        if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
        const attempt = retryCountRef.current;
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          if (pcRef.current !== pc || pc.connectionState === 'connected') return;
          try {
            pc.restartIce();
            negotiatePeer(pc, callId, peerUid, { iceRestart: true });
          } catch {
            // ignore
          }
        }, 900 * attempt);
      };

      if (isOfferer) {
        const audioTrack = localStreamRef.current?.getAudioTracks()[0] || null;
        const screenVideo = screenStreamRef.current?.getVideoTracks()[0] || null;
        const camVideo = localStreamRef.current?.getVideoTracks()[0] || null;
        const activeVideo = screenVideo || camVideo;
        if (audioTrack && localStreamRef.current) {
          pc.addTrack(audioTrack, localStreamRef.current);
        }
        const videoOwner = screenVideo ? screenStreamRef.current : localStreamRef.current;
        if (activeVideo && videoOwner) {
          pc.addTrack(activeVideo, videoOwner);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && uid) {
          sendDmCallSignalDoc(callId, uid, peerUid, 'ice', {
            candidate: sanitizeIceCandidate(event.candidate),
          });
        }
      };

      pc.onsignalingstatechange = () => {
        if (pcRef.current !== pc) return;
        if (pc.signalingState === 'stable') {
          ignoreOfferRef.current = false;
          if (pendingNegotiateRef.current && !makingOfferRef.current) {
            negotiatePeer(pc, callId, peerUid);
          }
        }
      };

      pc.ontrack = (event) => {
        const refresh = () => {
          if (pcRef.current !== pc) return;
          const map = new Map<string, MediaStreamTrack>();
          pc.getReceivers().forEach((r) => {
            if (r.track && r.track.readyState !== 'ended') map.set(r.track.id, r.track);
          });
          event.streams.forEach((s) => {
            s.getTracks().forEach((t) => {
              if (t.readyState !== 'ended') map.set(t.id, t);
            });
          });
          if (event.track && event.track.readyState !== 'ended') {
            map.set(event.track.id, event.track);
          }
          const tracks = Array.from(map.values());
          const trackKey = tracks.map((t) => t.id).sort().join('|');
          if (!remoteStreamRef.current || remoteStreamRef.current.trackKey !== trackKey) {
            const nextStream = new MediaStream(tracks);
            remoteStreamRef.current = { stream: nextStream, trackKey };
            setRemoteStream(nextStream);
          } else {
            setMediaTick((t) => t + 1);
          }
        };
        refresh();
        event.track.onunmute = refresh;
        event.track.onmute = refresh;
        event.track.onended = refresh;
      };

      pc.onconnectionstatechange = () => {
        if (pcRef.current !== pc) return;
        const st = pc.connectionState;
        setConnectionState(st);
        if (st === 'connected') {
          retryCountRef.current = 0;
          if (retryTimerRef.current !== null) {
            window.clearTimeout(retryTimerRef.current);
            retryTimerRef.current = null;
          }
        } else if (st === 'failed') {
          scheduleIceRestart();
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (pcRef.current !== pc) return;
        const iceState = pc.iceConnectionState;
        if (iceState === 'connected' || iceState === 'completed') {
          retryCountRef.current = 0;
          if (retryTimerRef.current !== null) {
            window.clearTimeout(retryTimerRef.current);
            retryTimerRef.current = null;
          }
        } else if (iceState === 'failed') {
          setConnectionState('failed');
          scheduleIceRestart();
        }
      };

      return pc;
    },
    [uid, negotiatePeer]
  );

  const acquireLocalMedia = useCallback(
    async (wantVideo: boolean): Promise<{ stream: MediaStream | null; hasVideo: boolean }> => {
      setMediaError(null);
      setMediaErrorIsPolicy(false);
      if (typeof window === 'undefined' || !window.isSecureContext) {
        setMediaError('Calls require a secure HTTPS connection.');
        return { stream: null, hasVideo: false };
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Your browser does not support voice or video calls.');
        return { stream: null, hasVideo: false };
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: wantVideo ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);
        const hasVid = stream.getVideoTracks().length > 0;
        setCameraOn(hasVid);
        setMicMuted(false);
        startAudioMeter(stream);
        return { stream, hasVideo: hasVid };
      } catch (err) {
        // If video failed (e.g. no webcam), fall back cleanly to audio-only
        if (wantVideo) {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
              video: false,
            });
            localStreamRef.current = audioOnly;
            setLocalStream(audioOnly);
            setCameraOn(false);
            setMicMuted(false);
            startAudioMeter(audioOnly);
            const desc = describeMediaError('camera', err);
            setMediaError(desc.message);
            setMediaErrorIsPolicy(desc.isPolicy);
            return { stream: audioOnly, hasVideo: false };
          } catch (audioErr) {
            const desc = describeMediaError('microphone', audioErr);
            setMediaError(desc.message);
            setMediaErrorIsPolicy(desc.isPolicy);
            return { stream: null, hasVideo: false };
          }
        }
        const desc = describeMediaError('microphone', err);
        setMediaError(desc.message);
        setMediaErrorIsPolicy(desc.isPolicy);
        return { stream: null, hasVideo: false };
      }
    },
    [startAudioMeter]
  );

  const startCall = useCallback(
    async (target: DmCallPeerTarget, mode: DmCallMode) => {
      if (!uid) return;
      if (activeCallIdRef.current) {
        onNotify('info', 'End your current call before starting a new one.');
        return;
      }
      callDeptRef.current = target.department;
      setMinimized(false);
      setActiveCallId(target.convId);

      // Optimistic call state so the ringing overlay appears immediately
      const optimisticCall: DmCallRecord = {
        id: target.convId,
        convId: target.convId,
        callerId: uid,
        callerName: user.name,
        callerInitials: user.initials,
        callerTone: 'bg-teal-800 text-white',
        callerAvatar: user.avatarUrl || undefined,
        calleeId: target.uid,
        calleeName: target.name,
        calleeInitials: target.initials,
        calleeTone: target.tone || 'bg-slate-800 text-white',
        calleeAvatar: target.avatarUrl || undefined,
        mode,
        status: 'ringing',
        callerVideoOn: mode === 'video',
        callerMuted: false,
        callerScreenSharing: false,
        calleeVideoOn: false,
        calleeMuted: false,
        calleeScreenSharing: false,
        updatedAtMs: Date.now(),
      };
      activeCallIdRef.current = target.convId;
      activeCallRef.current = optimisticCall;
      setActiveCall(optimisticCall);

      const { stream, hasVideo } = await acquireLocalMedia(mode === 'video');
      if (pcRef.current && stream) {
        const audioTrack = stream.getAudioTracks()[0] || null;
        const videoTrack = stream.getVideoTracks()[0] || null;
        if (audioTrack) await upsertTrack('audio', audioTrack, stream);
        if (videoTrack) await upsertTrack('video', videoTrack, stream);
      }
      try {
        await startDmCallDoc(
          target.convId,
          uid,
          user,
          {
            uid: target.uid,
            name: target.name,
            initials: target.initials,
            tone: target.tone,
            avatarUrl: target.avatarUrl,
          },
          mode,
          hasVideo,
          false
        );
        onLogCallMessage?.(
          target.convId,
          target.uid,
          target.department,
          mode === 'video' ? 'Started a video call' : 'Started a voice call'
        );

        // Auto-cancel unanswered call after 45 seconds
        if (ringTimeoutRef.current !== null) window.clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = window.setTimeout(() => {
          const cur = activeCallRef.current;
          if (cur && cur.id === target.convId && cur.status === 'ringing') {
            updateDmCallDoc(target.convId, { status: 'missed' }, { silent: true }).catch(() => {});
            onLogCallMessage?.(
              target.convId,
              target.uid,
              target.department,
              mode === 'video' ? 'Missed video call' : 'Missed voice call'
            );
            cleanupMediaAndPc();
            setActiveCallId(null);
            setActiveCall(null);
            onNotify('info', `${target.name} did not answer.`);
          }
        }, 45000);
      } catch (err) {
        cleanupMediaAndPc();
        setActiveCallId(null);
        setActiveCall(null);
        onNotify('error', err instanceof Error && !err.message.startsWith('{') ? err.message : 'Could not start call.');
      }
    },
    [uid, user, acquireLocalMedia, upsertTrack, cleanupMediaAndPc, onNotify, onLogCallMessage]
  );

  const acceptCall = useCallback(
    async (call: DmCallRecord) => {
      if (!uid) return;
      setIncomingCall(null);
      setMinimized(false);
      const acceptedCall: DmCallRecord = { ...call, status: 'accepted' };
      activeCallIdRef.current = call.id;
      activeCallRef.current = acceptedCall;
      setActiveCallId(call.id);
      setActiveCall(acceptedCall);

      await clearMyDmCallSignals(call.id, uid);
      const { stream, hasVideo } = await acquireLocalMedia(call.mode === 'video');
      // Critical race fix: if the caller's offer arrived before getUserMedia resolved,
      // attach the callee's mic/camera tracks immediately and renegotiate.
      if (pcRef.current && stream) {
        const audioTrack = stream.getAudioTracks()[0] || null;
        const videoTrack = stream.getVideoTracks()[0] || null;
        if (audioTrack) await upsertTrack('audio', audioTrack, stream);
        if (videoTrack) await upsertTrack('video', videoTrack, stream);
      }
      try {
        await updateDmCallDoc(call.id, {
          status: 'accepted',
          calleeVideoOn: hasVideo,
          calleeMuted: false,
          calleeScreenSharing: false,
        });
      } catch {
        cleanupMediaAndPc();
        setActiveCallId(null);
        setActiveCall(null);
        onNotify('error', 'Could not answer this call.');
      }
    },
    [uid, acquireLocalMedia, upsertTrack, cleanupMediaAndPc, onNotify]
  );

  const declineCall = useCallback(
    async (call: DmCallRecord) => {
      setIncomingCall(null);
      try {
        await updateDmCallDoc(call.id, { status: 'declined' }, { silent: true });
      } catch {
        // ignore
      }
    },
    []
  );

  const endCall = useCallback(async () => {
    const call = activeCallRef.current;
    const callId = activeCallIdRef.current;
    const secs = callSecondsRef.current;
    const peerUid = getPeerUid(call);
    const wasAccepted = call?.status === 'accepted';
    const nextStatus: DmCallStatus = wasAccepted ? 'ended' : 'missed';

    if (callId && uid && peerUid) {
      sendDmCallSignalDoc(callId, uid, peerUid, 'bye').catch(() => {});
    }
    if (callId) {
      updateDmCallDoc(callId, { status: nextStatus }, { silent: true }).catch(() => {});
      if (wasAccepted && call && call.callerId === uid && acceptedLoggedRef.current !== `${callId}-end`) {
        acceptedLoggedRef.current = `${callId}-end`;
        onLogCallMessage?.(
          callId,
          peerUid,
          callDeptRef.current,
          `Call ended · ${formatDurationShort(Math.max(1, secs))}`
        );
      }
    }
    cleanupMediaAndPc();
    setActiveCallId(null);
    setActiveCall(null);
    setMinimized(false);
  }, [uid, getPeerUid, cleanupMediaAndPc, onLogCallMessage]);

  const toggleMic = useCallback(async () => {
    setMediaError(null);
    const existing = localStreamRef.current?.getAudioTracks()[0];
    if (!existing || existing.readyState !== 'live') {
      const { stream } = await acquireLocalMedia(cameraOn);
      const track = stream?.getAudioTracks()[0] || null;
      if (track && pcRef.current) {
        await upsertTrack('audio', track, stream);
      }
      syncSelfFlags({ muted: false });
      return;
    }
    const nextMuted = deafened ? false : !micMuted;
    if (deafened) setDeafened(false);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
    syncSelfFlags({ muted: nextMuted });
  }, [acquireLocalMedia, cameraOn, deafened, micMuted, upsertTrack, syncSelfFlags]);

  const toggleCamera = useCallback(async () => {
    setMediaError(null);
    setMediaErrorIsPolicy(false);
    if (cameraOn) {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      setCameraOn(false);
      if (localStreamRef.current) {
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      }
      if (!screenSharing) {
        await upsertTrack('video', null, null);
      }
      syncSelfFlags({ videoOn: false });
      return;
    }
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      const camTrack = camStream.getVideoTracks()[0];
      if (!camTrack) return;
      camTrack.onended = () => {
        localStreamRef.current?.removeTrack(camTrack);
        if (localStreamRef.current) {
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        }
        setCameraOn(false);
        if (!screenStreamRef.current) upsertTrack('video', null, null);
        syncSelfFlags({ videoOn: false });
      };
      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      const merged = new MediaStream([...audioTracks, camTrack]);
      localStreamRef.current = merged;
      setLocalStream(merged);
      setCameraOn(true);
      if (!screenSharing) {
        await upsertTrack('video', camTrack, merged);
      }
      syncSelfFlags({ videoOn: true });
    } catch (err) {
      const desc = describeMediaError('camera', err);
      setMediaError(desc.message);
      setMediaErrorIsPolicy(desc.isPolicy);
    }
  }, [cameraOn, screenSharing, upsertTrack, syncSelfFlags]);

  const stopScreenShareInternal = useCallback(() => {
    stopStreamTracks(screenStreamRef.current);
    screenStreamRef.current = null;
    setScreenStream(null);
    setScreenSharing(false);
    const fallbackCam = localStreamRef.current?.getVideoTracks()[0] || null;
    upsertTrack('video', fallbackCam, fallbackCam ? localStreamRef.current : null);
    syncSelfFlags({ screenSharing: false });
  }, [upsertTrack, syncSelfFlags]);

  const toggleScreenShare = useCallback(async () => {
    setMediaError(null);
    setMediaErrorIsPolicy(false);
    if (screenSharing) {
      stopScreenShareInternal();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaError('Screen sharing is not supported in this browser.');
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const track = display.getVideoTracks()[0];
      if (!track) {
        stopStreamTracks(display);
        return;
      }
      track.onended = () => stopScreenShareInternal();
      screenStreamRef.current = display;
      setScreenStream(display);
      setScreenSharing(true);
      await upsertTrack('video', track, display);
      syncSelfFlags({ screenSharing: true });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const desc = describeMediaError('screen', err);
      setMediaError(desc.message);
      setMediaErrorIsPolicy(desc.isPolicy);
    }
  }, [screenSharing, stopScreenShareInternal, upsertTrack, syncSelfFlags]);

  const toggleDeafen = useCallback(() => {
    setDeafened((prev) => {
      const next = !prev;
      if (next && localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
        setMicMuted(true);
        syncSelfFlags({ muted: true });
      }
      return next;
    });
  }, [syncSelfFlags]);

  const retryConnection = useCallback(() => {
    const call = activeCallRef.current;
    const peerUid = getPeerUid(call);
    if (!call || !peerUid || call.status !== 'accepted') return;
    retryCountRef.current = 0;
    const oldPc = pcRef.current;
    if (oldPc) {
      try {
        oldPc.onicecandidate = null;
        oldPc.ontrack = null;
        oldPc.onconnectionstatechange = null;
        oldPc.oniceconnectionstatechange = null;
        oldPc.onsignalingstatechange = null;
        oldPc.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    remoteStreamRef.current = null;
    setRemoteStream(null);
    const pc = createPc(call.id, peerUid, true);
    setConnectionState('connecting');
    negotiatePeer(pc, call.id, peerUid);
  }, [getPeerUid, createPc, negotiatePeer]);

  // 1. Global listener for incoming & active DM calls
  useEffect(() => {
    if (!enabled || !uid) {
      setIncomingCall(null);
      return;
    }

    const unsub = onSnapshot(
      query(collection(db, 'dmCalls'), where('participantIds', 'array-contains', uid), limit(15)),
      (snap) => {
        let nextIncoming: DmCallRecord | null = null;
        const curActiveId = activeCallIdRef.current;
        let updatedActive: DmCallRecord | null = null;

        snap.forEach((d) => {
          const data = d.data();
          const rec: DmCallRecord = {
            id: d.id,
            convId: String(data.convId || d.id),
            callerId: String(data.callerId || ''),
            callerName: String(data.callerName || 'Member'),
            callerInitials: String(data.callerInitials || 'MK'),
            callerTone: String(data.callerTone || 'bg-slate-800 text-white'),
            callerAvatar: data.callerAvatar ? String(data.callerAvatar) : undefined,
            calleeId: String(data.calleeId || ''),
            calleeName: String(data.calleeName || 'Member'),
            calleeInitials: String(data.calleeInitials || 'MK'),
            calleeTone: String(data.calleeTone || 'bg-slate-800 text-white'),
            calleeAvatar: data.calleeAvatar ? String(data.calleeAvatar) : undefined,
            mode: data.mode === 'video' ? 'video' : 'voice',
            status: (data.status as DmCallStatus) || 'ended',
            callerVideoOn: Boolean(data.callerVideoOn),
            callerMuted: Boolean(data.callerMuted),
            callerScreenSharing: Boolean(data.callerScreenSharing),
            calleeVideoOn: Boolean(data.calleeVideoOn),
            calleeMuted: Boolean(data.calleeMuted),
            calleeScreenSharing: Boolean(data.calleeScreenSharing),
            updatedAtMs: toMillis(data.updatedAt),
          };

          if (curActiveId && rec.id === curActiveId) {
            updatedActive = rec;
          }

          if (
            rec.status === 'ringing' &&
            rec.calleeId === uid &&
            Date.now() - rec.updatedAtMs < 60000
          ) {
            if (!curActiveId) {
              nextIncoming = rec;
            }
          }
        });

        setIncomingCall(nextIncoming);

        if (curActiveId && updatedActive) {
          const rec = updatedActive as DmCallRecord;
          if (rec.status === 'declined' || rec.status === 'ended' || rec.status === 'missed') {
            if (rec.status === 'declined') {
              onNotify('info', `${rec.calleeName} declined the call.`);
            } else if (rec.status === 'ended' && activeCallRef.current?.status === 'accepted') {
              onNotify('info', 'Call ended.');
            }
            cleanupMediaAndPc();
            setActiveCallId(null);
            setActiveCall(null);
            setMinimized(false);
          } else {
            setActiveCall(rec);
            if (rec.status === 'accepted' && ringTimeoutRef.current !== null) {
              window.clearTimeout(ringTimeoutRef.current);
              ringTimeoutRef.current = null;
            }
          }
        }
      },
      (err) => {
        console.warn('DM calls listener error:', err);
      }
    );

    return () => unsub();
  }, [enabled, uid, cleanupMediaAndPc, onNotify]);

  // 2. Call timer when accepted
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'accepted') {
      setCallSeconds(0);
      return;
    }
    if (!callAcceptedAtRef.current) callAcceptedAtRef.current = Date.now();
    const timer = window.setInterval(() => {
      setCallSeconds(Math.floor((Date.now() - callAcceptedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall?.id, activeCall?.status]);

  // 3. Ringtone effects
  useEffect(() => {
    if (!incomingCall) return;
    return startRingtone('incoming');
  }, [incomingCall?.id]);

  useEffect(() => {
    if (!activeCall || activeCall.status !== 'ringing' || activeCall.callerId !== uid) return;
    return startRingtone('outgoing');
  }, [activeCall?.id, activeCall?.status, activeCall?.callerId, uid]);

  // 4. WebRTC signaling listener for the active accepted call
  useEffect(() => {
    if (!activeCallId || !uid || !activeCall || activeCall.status !== 'accepted') return;
    const isCaller = activeCall.callerId === uid;
    const peerUid = isCaller ? activeCall.calleeId : activeCall.callerId;
    const unsubs: Unsubscribe[] = [];

    // Listen for incoming signals addressed to selfUid
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'dmCalls', activeCallId, 'signals'),
          where('toUid', '==', uid),
          limit(60)
        ),
        (snap) => {
          snap.docChanges().forEach((change) => {
            if (change.type !== 'added') return;
            const sigId = change.doc.id;
            if (processedSignalsRef.current.has(sigId)) return;
            processedSignalsRef.current.add(sigId);
            const data = change.doc.data();
            const fromUid = String(data.fromUid || '');
            const sigType = String(data.type || '');
            if (!fromUid || fromUid === uid) {
              deleteDmCallSignalDoc(activeCallId, sigId);
              return;
            }

            signalQueueRef.current = signalQueueRef.current
              .catch(() => {})
              .then(async () => {
                try {
                  if (sigType === 'bye') {
                    cleanupMediaAndPc();
                    setActiveCallId(null);
                    setActiveCall(null);
                    setMinimized(false);
                    onNotify('info', 'Call ended.');
                  } else if (sigType === 'offer' && typeof data.sdp === 'string') {
                    const pc = createPc(activeCallId, fromUid, false);
                    const offerCollision = makingOfferRef.current || pc.signalingState !== 'stable';
                    const polite = uid < fromUid;
                    const ignoring = !polite && offerCollision;
                    ignoreOfferRef.current = ignoring;
                    if (ignoring) return;

                    if (offerCollision && pc.signalingState !== 'stable') {
                      await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
                    }
                    const offerDesc = JSON.parse(data.sdp) as RTCSessionDescriptionInit;
                    await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
                    ignoreOfferRef.current = false;

                    await attachOutgoingTracks(pc, true);

                    const queued = pendingIceRef.current;
                    pendingIceRef.current = [];
                    for (const cand of queued) {
                      await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                    }

                    const answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);
                    await sendDmCallSignalDoc(activeCallId, uid, fromUid, 'answer', {
                      sdp: JSON.stringify(answer),
                    });
                  } else if (sigType === 'answer' && typeof data.sdp === 'string') {
                    const pc = pcRef.current;
                    if (pc && pc.signalingState !== 'stable') {
                      const answerDesc = JSON.parse(data.sdp) as RTCSessionDescriptionInit;
                      await pc.setRemoteDescription(new RTCSessionDescription(answerDesc));
                      const queued = pendingIceRef.current;
                      pendingIceRef.current = [];
                      for (const cand of queued) {
                        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                      }
                    }
                  } else if (sigType === 'ice' && data.candidate) {
                    if (ignoreOfferRef.current) return;
                    const pc = pcRef.current;
                    const cand = data.candidate as RTCIceCandidateInit;
                    if (pc && pc.remoteDescription) {
                      await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                    } else {
                      pendingIceRef.current.push(cand);
                    }
                  }
                } catch (err) {
                  console.warn('DM call signaling error:', err);
                } finally {
                  deleteDmCallSignalDoc(activeCallId, sigId);
                }
              });
          });
        },
        (err) => {
          console.warn('DM call signals listener error:', err);
        }
      )
    );

    // Caller creates and sends the initial offer once callee accepts
    if (isCaller && offerSentForCallRef.current !== activeCallId) {
      offerSentForCallRef.current = activeCallId;
      const pc = createPc(activeCallId, peerUid, true);
      negotiatePeer(pc, activeCallId, peerUid);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [activeCallId, activeCall?.status, activeCall?.callerId, activeCall?.calleeId, uid, attachOutgoingTracks, cleanupMediaAndPc, createPc, negotiatePeer, onNotify]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupMediaAndPc();
    };
  }, [cleanupMediaAndPc]);

  return {
    incomingCall,
    activeCall,
    minimized,
    setMinimized,
    localStream,
    screenStream,
    remoteStream,
    connectionState,
    mediaTick,
    micMuted,
    cameraOn,
    screenSharing,
    deafened,
    isSpeaking,
    audioLevel,
    callSeconds,
    mediaError,
    mediaErrorIsPolicy,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    toggleDeafen,
    retryConnection,
    clearError: () => {
      setMediaError(null);
      setMediaErrorIsPolicy(false);
    },
  };
}
