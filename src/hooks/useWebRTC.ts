import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  deleteRoomSignalDoc,
  sendRoomSignalDoc,
  updateRoomSeatState,
} from '../lib/meldkinDb';
import {
  SHARED_RTC_CONFIG,
  isInEmbeddedFrame,
  isPolicyBlockedError,
} from '../lib/webrtcConfig';

export interface LiveSeatMember {
  uid: string;
  name: string;
  initials: string;
  avatarTone: string;
  avatarUrl?: string;
  muted: boolean;
  deafened: boolean;
  videoOn: boolean;
  sharingScreen: boolean;
}

export interface WebRTCState {
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  liveMembers: LiveSeatMember[];
  micActive: boolean;
  micMuted: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  deafened: boolean;
  isSpeaking: boolean;
  audioLevel: number;
  mediaError: string | null;
  mediaErrorIsPolicy: boolean;
  syncError: string | null;
  peerStates: Record<string, RTCPeerConnectionState>;
  mediaTick: number;
  permissionState: 'idle' | 'requesting' | 'granted' | 'denied';
  toggleMic: () => Promise<void>;
  toggleCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  toggleDeafen: () => void;
  retryPeer: (peerUid: string) => void;
  clearError: () => void;
  requestMediaAccess: () => Promise<void>;
  leaveMedia: () => void;
}

function sanitizeIceCandidate(candidate: RTCIceCandidate): Record<string, unknown> {
  const raw = candidate.toJSON() as Record<string, unknown>;
  const clean: Record<string, unknown> = {};
  Object.keys(raw).forEach((key) => {
    if (raw[key] !== undefined) clean[key] = raw[key];
  });
  return clean;
}

function describeMediaError(kind: 'microphone' | 'camera' | 'screen', err: unknown): { message: string; isPolicy: boolean } {
  const name = err instanceof DOMException ? err.name : '';
  const msg = err instanceof Error ? err.message : '';
  const label = kind === 'microphone' ? 'Microphone' : kind === 'camera' ? 'Camera' : 'Screen sharing';
  const embedded = isInEmbeddedFrame();

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return {
      message: `${label} requires a secure HTTPS connection.`,
      isPolicy: false,
    };
  }
  if (isPolicyBlockedError(err)) {
    return {
      message: `${label} is blocked inside this embedded preview frame. Open this page in a full browser tab to grant access.`,
      isPolicy: true,
    };
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    if (embedded) {
      return {
        message: `${label} access was denied or blocked by the embedded preview. Try opening this app in a full browser tab and allowing access.`,
        isPolicy: true,
      };
    }
    if (kind === 'screen') {
      return {
        message: 'Screen sharing permission was denied or cancelled. Allow screen access in your browser if blocked.',
        isPolicy: false,
      };
    }
    return {
      message: `${label} access was denied. Click the lock/camera icon in your browser address bar to allow it, then try again.`,
      isPolicy: false,
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      message: `No ${kind === 'screen' ? 'capturable display' : kind} detected on this device.`,
      isPolicy: false,
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      message: `${label} is already in use by another app or browser tab. Close it there and retry.`,
      isPolicy: false,
    };
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      message: `${label} does not support the requested media format on this device.`,
      isPolicy: false,
    };
  }
  if (name === 'NotSupportedError' || name === 'TypeError') {
    return {
      message: `${label} is not supported in this browser or context.`,
      isPolicy: embedded,
    };
  }
  return {
    message: msg ? `Could not start ${label.toLowerCase()}: ${msg}` : `Could not start ${label.toLowerCase()}.`,
    isPolicy: embedded,
  };
}

function stopStreamTracks(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // ignore stop errors
    }
  });
}

export function useWebRTC(params: {
  roomId: string | null;
  selfUid: string | null;
  allowVideo: boolean;
  allowScreenShare: boolean;
  muteOnJoin: boolean;
  isRoomHost: boolean;
  audioDisabled?: boolean;
}): WebRTCState {
  const {
    roomId,
    selfUid,
    allowVideo,
    allowScreenShare,
    muteOnJoin,
    isRoomHost,
    audioDisabled = false,
  } = params;

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [liveMembers, setLiveMembers] = useState<LiveSeatMember[]>([]);

  const [micActive, setMicActive] = useState(false);
  const [micMuted, setMicMuted] = useState(audioDisabled);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaErrorIsPolicy, setMediaErrorIsPolicy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [peerStates, setPeerStates] = useState<Record<string, RTCPeerConnectionState>>({});
  const [mediaTick, setMediaTick] = useState(0);
  const [permissionState, setPermissionState] = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamRefs = useRef<Map<string, { stream: MediaStream; trackKey: string }>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const pendingNegotiateRef = useRef<Set<string>>(new Set());
  const ignoreOfferRef = useRef<Map<string, boolean>>(new Map());
  const retryCountsRef = useRef<Map<string, number>>(new Map());
  const retryTimersRef = useRef<Map<string, number>>(new Map());
  const signalQueuesRef = useRef<Map<string, Promise<void>>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const processedSignalsRef = useRef<Set<string>>(new Set());
  const autoMicRoomRef = useRef<string | null>(null);

  const activeRoomId = roomId && !roomId.startsWith('pending-') ? roomId : null;

  // Helper: sync current local outgoing tracks into an RTCPeerConnection.
  // Always reuses existing transceivers (even when sender.track is null) so Unified-Plan
  // m-line order stays stable across offer/answer renegotiations.
  const attachOutgoingTracks = useCallback(
    async (pc: RTCPeerConnection, allowAddTransceiver: boolean) => {
      const audioTrack = audioDisabled ? null : localStreamRef.current?.getAudioTracks()[0] || null;
      const screenVideo = screenStreamRef.current?.getVideoTracks()[0] || null;
      const camVideo = localStreamRef.current?.getVideoTracks()[0] || null;
      const activeVideo = screenVideo || camVideo;

      const syncKind = async (
        kind: 'audio' | 'video',
        track: MediaStreamTrack | null,
        ownerStream: MediaStream | null
      ) => {
        if (!track) return;
        const transceiver = pc.getTransceivers().find(
          (t) =>
            t.sender.track?.kind === kind ||
            t.receiver.track?.kind === kind
        );
        if (transceiver) {
          await transceiver.sender.replaceTrack(track).catch(() => {});
          if (transceiver.direction === 'recvonly' || transceiver.direction === 'inactive') {
            transceiver.direction = 'sendrecv';
          }
        } else if (allowAddTransceiver && ownerStream) {
          pc.addTrack(track, ownerStream);
        }
      };

      await syncKind('audio', audioTrack, localStreamRef.current);
      const videoOwner = screenVideo ? screenStreamRef.current : localStreamRef.current;
      await syncKind('video', activeVideo, videoOwner);
    },
    [audioDisabled]
  );

  const negotiatePeer = useCallback(
    (pc: RTCPeerConnection, peerUid: string, opts?: { iceRestart?: boolean }) => {
      if (!activeRoomId || !selfUid) return;
      if (pc.connectionState === 'closed') return;
      if (makingOfferRef.current.get(peerUid) || pc.signalingState !== 'stable') {
        pendingNegotiateRef.current.add(peerUid);
        return;
      }
      makingOfferRef.current.set(peerUid, true);
      pendingNegotiateRef.current.delete(peerUid);
      const offerOpts: RTCOfferOptions = {
        offerToReceiveAudio: !audioDisabled,
        offerToReceiveVideo: true,
        ...(opts?.iceRestart ? { iceRestart: true } : {}),
      };
      pc.createOffer(offerOpts)
        .then((offer) => {
          if (pc.signalingState !== 'stable') return null;
          return pc.setLocalDescription(offer).then(() => offer);
        })
        .then((offer) => {
          if (!offer) return;
          return sendRoomSignalDoc(activeRoomId, selfUid, peerUid, 'offer', {
            sdp: JSON.stringify(offer),
          });
        })
        .catch(() => {})
        .finally(() => {
          makingOfferRef.current.set(peerUid, false);
          if (pendingNegotiateRef.current.has(peerUid) && pc.signalingState === 'stable' && pc.connectionState !== 'closed') {
            negotiatePeer(pc, peerUid);
          }
        });
    },
    [activeRoomId, selfUid, audioDisabled]
  );

  const upsertTrackOnPeer = useCallback(
    async (
      pc: RTCPeerConnection,
      peerUid: string,
      kind: 'audio' | 'video',
      track: MediaStreamTrack | null,
      ownerStream: MediaStream | null
    ) => {
      const transceiver = pc.getTransceivers().find(
        (t) => t.sender.track?.kind === kind || t.receiver.track?.kind === kind
      );
      if (transceiver) {
        await transceiver.sender.replaceTrack(track).catch(() => {});
        if (track && (transceiver.direction === 'recvonly' || transceiver.direction === 'inactive')) {
          transceiver.direction = 'sendrecv';
          negotiatePeer(pc, peerUid);
        } else if (track) {
          negotiatePeer(pc, peerUid);
        }
      } else if (track && ownerStream) {
        pc.addTrack(track, ownerStream);
        negotiatePeer(pc, peerUid);
      }
    },
    [negotiatePeer]
  );

  const replaceVideoOnAllPeers = useCallback(
    (newVideoTrack: MediaStreamTrack | null, ownerStream: MediaStream | null) => {
      peersRef.current.forEach((pc, peerUid) => {
        upsertTrackOnPeer(pc, peerUid, 'video', newVideoTrack, ownerStream);
      });
    },
    [upsertTrackOnPeer]
  );

  const clearRetryTimer = useCallback((peerUid: string) => {
    const timer = retryTimersRef.current.get(peerUid);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      retryTimersRef.current.delete(peerUid);
    }
  }, []);

  const closePeer = useCallback((peerUid: string, keepRetryState = false) => {
    clearRetryTimer(peerUid);
    const pc = peersRef.current.get(peerUid);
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
      peersRef.current.delete(peerUid);
    }
    remoteStreamRefs.current.delete(peerUid);
    pendingIceRef.current.delete(peerUid);
    makingOfferRef.current.delete(peerUid);
    pendingNegotiateRef.current.delete(peerUid);
    ignoreOfferRef.current.delete(peerUid);
    if (!keepRetryState) {
      retryCountsRef.current.delete(peerUid);
    }
    setPeerStates((prev) => {
      if (!(peerUid in prev)) return prev;
      const next = { ...prev };
      delete next[peerUid];
      return next;
    });
    setRemoteStreams((prev) => {
      if (!(peerUid in prev)) return prev;
      const next = { ...prev };
      delete next[peerUid];
      return next;
    });
  }, [clearRetryTimer]);

  const scheduleReconnectOfferRef = useRef<(peerUid: string, pc: RTCPeerConnection) => void>(() => {});

  const createPeerConnection = useCallback(
    (peerUid: string, isOfferer: boolean): RTCPeerConnection => {
      const existing = peersRef.current.get(peerUid);
      if (existing && existing.connectionState !== 'closed') return existing;

      const pc = new RTCPeerConnection(SHARED_RTC_CONFIG);
      peersRef.current.set(peerUid, pc);
      setPeerStates((prev) => ({ ...prev, [peerUid]: pc.connectionState || 'new' }));

      if (isOfferer) {
        // Attach local tracks synchronously on the offerer before createOffer()
        // so the initial offer includes audio/video senders in clean m-line order.
        const audioTrack = audioDisabled ? null : localStreamRef.current?.getAudioTracks()[0] || null;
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
        if (event.candidate && activeRoomId && selfUid) {
          sendRoomSignalDoc(activeRoomId, selfUid, peerUid, 'ice', {
            candidate: sanitizeIceCandidate(event.candidate),
          });
        }
      };

      pc.onsignalingstatechange = () => {
        if (peersRef.current.get(peerUid) !== pc) return;
        if (pc.signalingState === 'stable') {
          ignoreOfferRef.current.delete(peerUid);
          if (pendingNegotiateRef.current.has(peerUid) && !makingOfferRef.current.get(peerUid)) {
            negotiatePeer(pc, peerUid);
          }
        }
      };

      pc.ontrack = (event) => {
        const refreshRemoteStream = () => {
          if (peersRef.current.get(peerUid) !== pc) return;
          const collected = new Map<string, MediaStreamTrack>();
          pc.getReceivers().forEach((r) => {
            if (r.track && r.track.readyState !== 'ended') {
              collected.set(r.track.id, r.track);
            }
          });
          event.streams.forEach((s) => {
            s.getTracks().forEach((t) => {
              if (t.readyState !== 'ended') collected.set(t.id, t);
            });
          });
          if (event.track && event.track.readyState !== 'ended') {
            collected.set(event.track.id, event.track);
          }
          const tracks = Array.from(collected.values());
          const trackKey = tracks.map((t) => t.id).sort().join('|');
          const cached = remoteStreamRefs.current.get(peerUid);

          if (!cached || cached.trackKey !== trackKey) {
            const nextStream = new MediaStream(tracks);
            remoteStreamRefs.current.set(peerUid, { stream: nextStream, trackKey });
            setRemoteStreams((prev) => ({
              ...prev,
              [peerUid]: nextStream,
            }));
          } else {
            // Keep same MediaStream reference so <audio>/<video> elements are not torn down
            // on simple mute/unmute events, while still triggering UI re-render.
            setMediaTick((t) => t + 1);
          }
        };

        refreshRemoteStream();
        event.track.onunmute = refreshRemoteStream;
        event.track.onmute = refreshRemoteStream;
        event.track.onended = refreshRemoteStream;
      };

      pc.onconnectionstatechange = () => {
        if (peersRef.current.get(peerUid) !== pc) return;
        const state = pc.connectionState;
        setPeerStates((prev) => ({ ...prev, [peerUid]: state }));
        if (state === 'connected') {
          clearRetryTimer(peerUid);
          retryCountsRef.current.delete(peerUid);
          return;
        }
        if (state === 'closed') {
          closePeer(peerUid);
          return;
        }
        if (state === 'failed') {
          scheduleReconnectOfferRef.current(peerUid, pc);
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (peersRef.current.get(peerUid) !== pc) return;
        const iceState = pc.iceConnectionState;
        if (iceState === 'connected' || iceState === 'completed') {
          clearRetryTimer(peerUid);
          retryCountsRef.current.delete(peerUid);
        } else if (iceState === 'failed') {
          setPeerStates((prev) => ({ ...prev, [peerUid]: 'failed' }));
          scheduleReconnectOfferRef.current(peerUid, pc);
        }
      };

      return pc;
    },
    [activeRoomId, selfUid, audioDisabled, clearRetryTimer, closePeer, negotiatePeer]
  );

  // Automatic backoff retry helper when a peer connection fails
  const initiateFreshOffer = useCallback(
    (peerUid: string, resetRetries = false) => {
      if (!activeRoomId || !selfUid || peerUid === selfUid) return;
      if (resetRetries) retryCountsRef.current.delete(peerUid);
      closePeer(peerUid, !resetRetries);
      const pc = createPeerConnection(peerUid, true);
      setPeerStates((prev) => ({ ...prev, [peerUid]: 'connecting' }));
      negotiatePeer(pc, peerUid);
    },
    [activeRoomId, selfUid, closePeer, createPeerConnection, negotiatePeer]
  );

  useEffect(() => {
    scheduleReconnectOfferRef.current = (peerUid: string, pc: RTCPeerConnection) => {
      const attempts = retryCountsRef.current.get(peerUid) || 0;
      if (attempts >= 3) {
        return;
      }
      retryCountsRef.current.set(peerUid, attempts + 1);
      clearRetryTimer(peerUid);
      const delayMs = 900 * (attempts + 1);
      const timer = window.setTimeout(() => {
        retryTimersRef.current.delete(peerUid);
        if (peersRef.current.get(peerUid) !== pc) return;
        if (pc.connectionState === 'connected') return;
        if (selfUid && selfUid > peerUid) {
          try {
            pc.restartIce();
            negotiatePeer(pc, peerUid, { iceRestart: true });
          } catch {
            initiateFreshOffer(peerUid);
          }
        } else if (attempts >= 1) {
          // If the higher-UID peer hasn't recovered after first attempt, initiate a fresh offer
          initiateFreshOffer(peerUid);
        }
      }, delayMs);
      retryTimersRef.current.set(peerUid, timer);
    };
  }, [clearRetryTimer, initiateFreshOffer, negotiatePeer, selfUid]);

  const retryPeer = useCallback(
    (peerUid: string) => {
      initiateFreshOffer(peerUid, true);
    },
    [initiateFreshOffer]
  );

  // Stop audio level meter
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

  // Start real microphone RMS volume detector using Web Audio API
  const startAudioMeter = useCallback((stream: MediaStream) => {
    stopAudioMeter();
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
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
        const enabled = audioTrack.enabled && audioTrack.readyState === 'live';
        setAudioLevel(enabled ? Math.min(1, avg * 3) : 0);
        setIsSpeaking(enabled && avg > 0.06);
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // ignore AudioContext restriction errors
    }
  }, [stopAudioMeter]);

  // Acquire real microphone stream
  const ensureMicrophone = useCallback(async (): Promise<MediaStream | null> => {
    if (audioDisabled) {
      setMicMuted(true);
      setMicActive(false);
      return null;
    }
    setMediaError(null);
    setMediaErrorIsPolicy(false);
    if (!window.isSecureContext) {
      setMediaError('Microphone requires a secure HTTPS connection.');
      setPermissionState('denied');
      return null;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaError('Your browser does not support live microphone access.');
      setPermissionState('denied');
      return null;
    }

    const existingAudio = localStreamRef.current?.getAudioTracks()[0];
    if (existingAudio && existingAudio.readyState === 'live') {
      return localStreamRef.current;
    }

    setPermissionState('requesting');
    try {
      let audioStream: MediaStream;
      try {
        audioStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch (innerErr) {
        const innerName = innerErr instanceof DOMException ? innerErr.name : '';
        if (innerName === 'OverconstrainedError' || innerName === 'ConstraintNotSatisfiedError' || innerName === 'TypeError') {
          audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        } else {
          throw innerErr;
        }
      }

      const currentTracks = localStreamRef.current?.getVideoTracks() || [];
      const merged = new MediaStream([...audioStream.getAudioTracks(), ...currentTracks]);
      localStreamRef.current = merged;
      setLocalStream(merged);
      setMicActive(true);
      setPermissionState('granted');

      const shouldStartMuted = muteOnJoin && !isRoomHost;
      audioStream.getAudioTracks().forEach((t) => {
        t.enabled = !shouldStartMuted;
      });
      setMicMuted(shouldStartMuted);
      startAudioMeter(merged);

      // Attach audio track to existing peer connections (upgrade recvonly -> sendrecv if needed)
      const audioTrack = merged.getAudioTracks()[0] || null;
      peersRef.current.forEach((pc, peerUid) => {
        upsertTrackOnPeer(pc, peerUid, 'audio', audioTrack, merged);
      });

      if (activeRoomId && selfUid) {
        updateRoomSeatState(activeRoomId, selfUid, { muted: shouldStartMuted }, { silent: true }).catch(() => {});
      }
      return merged;
    } catch (err) {
      setPermissionState('denied');
      const { message, isPolicy } = describeMediaError('microphone', err);
      setMediaError(message);
      setMediaErrorIsPolicy(isPolicy);
      return null;
    }
  }, [audioDisabled, activeRoomId, selfUid, muteOnJoin, isRoomHost, startAudioMeter, upsertTrackOnPeer]);

  // Explicit media permission request button
  const requestMediaAccess = useCallback(async () => {
    if (audioDisabled) return;
    await ensureMicrophone();
  }, [audioDisabled, ensureMicrophone]);

  // Toggle microphone on/off (permanently disabled in silent study rooms)
  const toggleMic = useCallback(async () => {
    if (audioDisabled) {
      setMicMuted(true);
      return;
    }
    setMediaError(null);
    if (!localStreamRef.current?.getAudioTracks()[0] || localStreamRef.current.getAudioTracks()[0].readyState !== 'live') {
      await ensureMicrophone();
      return;
    }

    const nextMuted = deafened ? false : !micMuted;
    if (deafened) setDeafened(false);

    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);

    if (activeRoomId && selfUid) {
      updateRoomSeatState(activeRoomId, selfUid, { muted: nextMuted, deafened: false }, { silent: true }).catch(() => {});
    }
  }, [audioDisabled, deafened, micMuted, activeRoomId, selfUid, ensureMicrophone]);

  // Toggle real camera video on/off
  const toggleCamera = useCallback(async () => {
    setMediaError(null);
    setMediaErrorIsPolicy(false);
    if (!allowVideo) {
      setMediaError('Cameras are disabled by the room host.');
      return;
    }
    if (!window.isSecureContext) {
      setMediaError('Camera access requires a secure HTTPS connection.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaError('Camera access is not supported in this browser.');
      return;
    }

    if (cameraOn) {
      const vidTracks = localStreamRef.current?.getVideoTracks() || [];
      vidTracks.forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      setCameraOn(false);
      if (localStreamRef.current) {
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      }
      if (!screenSharing) {
        replaceVideoOnAllPeers(null, null);
      }
      if (activeRoomId && selfUid) {
        updateRoomSeatState(activeRoomId, selfUid, { videoOn: false }, { silent: true }).catch(() => {});
      }
      return;
    }

    try {
      let camStream: MediaStream;
      try {
        camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        });
      } catch (innerErr) {
        const innerName = innerErr instanceof DOMException ? innerErr.name : '';
        if (
          innerName === 'OverconstrainedError' ||
          innerName === 'ConstraintNotSatisfiedError' ||
          innerName === 'NotReadableError' ||
          innerName === 'TypeError'
        ) {
          camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw innerErr;
        }
      }
      const camTrack = camStream.getVideoTracks()[0];
      if (!camTrack) return;

      camTrack.onended = () => {
        localStreamRef.current?.removeTrack(camTrack);
        if (localStreamRef.current) {
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        }
        setCameraOn(false);
        if (!screenStreamRef.current) {
          replaceVideoOnAllPeers(null, null);
        }
        if (activeRoomId && selfUid) {
          updateRoomSeatState(activeRoomId, selfUid, { videoOn: false }, { silent: true }).catch(() => {});
        }
      };

      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      const merged = new MediaStream([...audioTracks, camTrack]);
      localStreamRef.current = merged;
      setLocalStream(merged);
      setCameraOn(true);
      setPermissionState('granted');

      if (!screenSharing) {
        replaceVideoOnAllPeers(camTrack, merged);
      }

      if (activeRoomId && selfUid) {
        updateRoomSeatState(activeRoomId, selfUid, { videoOn: true }, { silent: true }).catch(() => {});
      }
    } catch (err) {
      const { message, isPolicy } = describeMediaError('camera', err);
      setMediaError(message);
      setMediaErrorIsPolicy(isPolicy);
    }
  }, [allowVideo, cameraOn, screenSharing, activeRoomId, selfUid, replaceVideoOnAllPeers]);

  // Stop screen share helper
  const stopScreenShareInternal = useCallback(() => {
    stopStreamTracks(screenStreamRef.current);
    screenStreamRef.current = null;
    setScreenStream(null);
    setScreenSharing(false);

    const fallbackCam = localStreamRef.current?.getVideoTracks()[0] || null;
    replaceVideoOnAllPeers(fallbackCam, fallbackCam ? localStreamRef.current : null);

    if (activeRoomId && selfUid) {
      updateRoomSeatState(activeRoomId, selfUid, { sharingScreen: false }, { silent: true }).catch(() => {});
    }
  }, [activeRoomId, selfUid, replaceVideoOnAllPeers]);

  // Toggle real screen share
  const toggleScreenShare = useCallback(async () => {
    setMediaError(null);
    setMediaErrorIsPolicy(false);
    if (!allowScreenShare) {
      setMediaError('Screen sharing is disabled by the room host.');
      return;
    }
    if (!window.isSecureContext) {
      setMediaError('Screen sharing requires a secure HTTPS connection.');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaError('Screen sharing is not supported in this browser (note: most mobile browsers do not support screen capture).');
      return;
    }

    if (screenSharing) {
      stopScreenShareInternal();
      return;
    }

    try {
      let display: MediaStream;
      try {
        display = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: !audioDisabled,
        });
      } catch (innerErr) {
        const innerName = innerErr instanceof DOMException ? innerErr.name : '';
        if (
          innerName === 'NotSupportedError' ||
          innerName === 'NotReadableError' ||
          innerName === 'OverconstrainedError' ||
          innerName === 'InvalidStateError' ||
          innerName === 'TypeError'
        ) {
          display = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false,
          });
        } else {
          throw innerErr;
        }
      }
      const displayTrack = display.getVideoTracks()[0];
      if (!displayTrack) {
        stopStreamTracks(display);
        return;
      }

      displayTrack.onended = () => {
        stopScreenShareInternal();
      };

      screenStreamRef.current = display;
      setScreenStream(display);
      setScreenSharing(true);

      replaceVideoOnAllPeers(displayTrack, display);

      if (activeRoomId && selfUid) {
        updateRoomSeatState(activeRoomId, selfUid, { sharingScreen: true }, { silent: true }).catch(() => {});
      }
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      // If user actively cancelled the picker (not policy-blocked), avoid showing a scary error
      const isPolicy = isPolicyBlockedError(err);
      if (name === 'AbortError') return;
      if (name === 'NotAllowedError' && !isPolicy && !isInEmbeddedFrame()) {
        setMediaError('Screen sharing was cancelled or denied. If blocked, allow screen capture in your browser settings.');
        setMediaErrorIsPolicy(false);
        return;
      }
      const described = describeMediaError('screen', err);
      setMediaError(described.message);
      setMediaErrorIsPolicy(described.isPolicy);
    }
  }, [allowScreenShare, screenSharing, activeRoomId, selfUid, audioDisabled, replaceVideoOnAllPeers, stopScreenShareInternal]);

  const toggleDeafen = useCallback(() => {
    setDeafened((prev) => {
      const next = !prev;
      if (next && localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
        setMicMuted(true);
      }
      if (activeRoomId && selfUid) {
        updateRoomSeatState(activeRoomId, selfUid, { deafened: next, ...(next ? { muted: true } : {}) }, { silent: true }).catch(() => {});
      }
      return next;
    });
  }, [activeRoomId, selfUid]);

  const leaveMedia = useCallback(() => {
    stopAudioMeter();
    peersRef.current.forEach((_, peerUid) => {
      if (activeRoomId && selfUid) {
        sendRoomSignalDoc(activeRoomId, selfUid, peerUid, 'bye').catch(() => {});
      }
      closePeer(peerUid);
    });
    stopStreamTracks(screenStreamRef.current);
    stopStreamTracks(localStreamRef.current);
    screenStreamRef.current = null;
    localStreamRef.current = null;
    setScreenStream(null);
    setLocalStream(null);
    setMicActive(false);
    setCameraOn(false);
    setScreenSharing(false);
    setDeafened(false);
    setPermissionState('idle');
    setMediaError(null);
    setMediaErrorIsPolicy(false);
    setSyncError(null);
    setPeerStates({});
    remoteStreamRefs.current.clear();
    autoMicRoomRef.current = null;
    retryTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    retryTimersRef.current.clear();
    retryCountsRef.current.clear();
    pendingNegotiateRef.current.clear();
    signalQueuesRef.current.clear();
    processedSignalsRef.current.clear();
  }, [activeRoomId, selfUid, stopAudioMeter, closePeer]);

  // Turn off camera/screen if host revokes permission
  useEffect(() => {
    if (!allowVideo && cameraOn) {
      const vidTracks = localStreamRef.current?.getVideoTracks() || [];
      vidTracks.forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      setCameraOn(false);
      if (!screenSharing) replaceVideoOnAllPeers(null, null);
    }
  }, [allowVideo, cameraOn, screenSharing, replaceVideoOnAllPeers]);

  useEffect(() => {
    if (!allowScreenShare && screenSharing) {
      stopScreenShareInternal();
    }
  }, [allowScreenShare, screenSharing, stopScreenShareInternal]);

  // Subscribe to live room members and WebRTC signaling when joined
  useEffect(() => {
    if (!activeRoomId || !selfUid) {
      setLiveMembers([]);
      setSyncError(null);
      return;
    }

    setSyncError(null);
    const unsubs: Unsubscribe[] = [];

    // 1. Live room seats
    unsubs.push(
      onSnapshot(
        query(collection(db, 'rooms', activeRoomId, 'members'), limit(50)),
        (snap) => {
          setSyncError(null);
          const members: LiveSeatMember[] = [];
          const presentUids = new Set<string>();
          snap.forEach((d) => {
            const data = d.data();
            const memberUid = String(data.uid || d.id);
            presentUids.add(memberUid);
            members.push({
              uid: memberUid,
              name: String(data.name || 'Member'),
              initials: String(data.initials || 'MK'),
              avatarTone: String(data.avatarTone || 'bg-slate-800 text-white'),
              avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
              muted: Boolean(data.muted),
              deafened: Boolean(data.deafened),
              videoOn: Boolean(data.videoOn),
              sharingScreen: Boolean(data.sharingScreen),
            });
          });
          setLiveMembers(members);

          // Disconnect peers who left the room
          peersRef.current.forEach((_, peerUid) => {
            if (!presentUids.has(peerUid)) {
              closePeer(peerUid);
            }
          });

          // Tie-breaker: lexicographically higher UID initiates WebRTC offer
          members.forEach((m) => {
            if (m.uid === selfUid) return;
            if (!peersRef.current.has(m.uid) && selfUid > m.uid) {
              const pc = createPeerConnection(m.uid, true);
              negotiatePeer(pc, m.uid);
            }
          });
        },
        (err) => {
          console.warn('Room members listener error:', err);
          setSyncError('Could not sync room participants. Try rejoining this room.');
        }
      )
    );

    // 2. Incoming WebRTC signals addressed to selfUid (serialized per peer)
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'rooms', activeRoomId, 'signals'),
          where('toUid', '==', selfUid),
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
            if (!fromUid || fromUid === selfUid) {
              deleteRoomSignalDoc(activeRoomId, sigId);
              return;
            }

            const prevTask = signalQueuesRef.current.get(fromUid) || Promise.resolve();
            const nextTask = prevTask
              .catch(() => {})
              .then(async () => {
                try {
                  if (sigType === 'bye') {
                    closePeer(fromUid);
                  } else if (sigType === 'offer' && typeof data.sdp === 'string') {
                    const pc = createPeerConnection(fromUid, false);
                    const offerCollision =
                      Boolean(makingOfferRef.current.get(fromUid)) || pc.signalingState !== 'stable';
                    const polite = selfUid < fromUid;
                    const ignoring = !polite && offerCollision;
                    ignoreOfferRef.current.set(fromUid, ignoring);
                    if (ignoring) return;

                    if (offerCollision && pc.signalingState !== 'stable') {
                      await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
                    }

                    const offerDesc = JSON.parse(data.sdp) as RTCSessionDescriptionInit;
                    await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
                    ignoreOfferRef.current.set(fromUid, false);

                    // Attach any existing local mic/cam/screen tracks onto matching remote transceivers
                    await attachOutgoingTracks(pc, true);

                    const queued = pendingIceRef.current.get(fromUid) || [];
                    for (const cand of queued) {
                      await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                    }
                    pendingIceRef.current.delete(fromUid);

                    const answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);
                    await sendRoomSignalDoc(activeRoomId, selfUid, fromUid, 'answer', {
                      sdp: JSON.stringify(answer),
                    });
                  } else if (sigType === 'answer' && typeof data.sdp === 'string') {
                    const pc = peersRef.current.get(fromUid);
                    if (pc && pc.signalingState !== 'stable') {
                      const answerDesc = JSON.parse(data.sdp) as RTCSessionDescriptionInit;
                      await pc.setRemoteDescription(new RTCSessionDescription(answerDesc));
                      const queued = pendingIceRef.current.get(fromUid) || [];
                      for (const cand of queued) {
                        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                      }
                      pendingIceRef.current.delete(fromUid);
                    }
                  } else if (sigType === 'ice' && data.candidate) {
                    if (ignoreOfferRef.current.get(fromUid)) return;
                    const pc = peersRef.current.get(fromUid);
                    const cand = data.candidate as RTCIceCandidateInit;
                    if (pc && pc.remoteDescription) {
                      await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                    } else {
                      const list = pendingIceRef.current.get(fromUid) || [];
                      list.push(cand);
                      pendingIceRef.current.set(fromUid, list);
                    }
                  }
                } catch (err) {
                  console.warn('WebRTC signaling error:', err);
                } finally {
                  deleteRoomSignalDoc(activeRoomId, sigId);
                }
              });
            signalQueuesRef.current.set(fromUid, nextTask);
          });
        },
        (err) => {
          console.warn('Signals listener error:', err);
          setSyncError('Voice signaling was interrupted. Try rejoining or retrying the connection.');
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [activeRoomId, selfUid, attachOutgoingTracks, closePeer, createPeerConnection, negotiatePeer]);

  // Auto-acquire microphone once per Lounge VC join so participants can hear each other right away
  useEffect(() => {
    if (!activeRoomId || !selfUid || audioDisabled) return;
    if (autoMicRoomRef.current === activeRoomId) return;
    autoMicRoomRef.current = activeRoomId;
    ensureMicrophone().catch(() => {});
  }, [activeRoomId, selfUid, audioDisabled, ensureMicrophone]);

  // Clean up media tracks on room switch / unmount
  useEffect(() => {
    return () => {
      leaveMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoomId]);

  return {
    localStream,
    screenStream,
    remoteStreams,
    liveMembers,
    micActive,
    micMuted,
    cameraOn,
    screenSharing,
    deafened,
    isSpeaking,
    audioLevel,
    mediaError,
    mediaErrorIsPolicy,
    syncError,
    peerStates,
    mediaTick,
    permissionState,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    toggleDeafen,
    retryPeer,
    clearError: () => {
      setMediaError(null);
      setMediaErrorIsPolicy(false);
      setSyncError(null);
    },
    requestMediaAccess,
    leaveMedia,
  };
}
