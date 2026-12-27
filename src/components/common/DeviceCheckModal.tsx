import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FlipHorizontal2,
  Headphones,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { isInEmbeddedFrame, isPolicyBlockedError } from '../../lib/webrtcConfig';

type CheckTab = 'mic' | 'speaker' | 'camera';

interface DeviceCheckModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: CheckTab;
  silentRoomNote?: boolean;
}

interface MediaDeviceOption {
  deviceId: string;
  label: string;
}

function stopStream(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((t) => {
    try {
      t.stop();
    } catch {
      // ignore
    }
  });
}

function describeError(kind: 'mic' | 'camera', err: unknown): { msg: string; policy: boolean } {
  const name = err instanceof DOMException ? err.name : '';
  const label = kind === 'mic' ? 'Microphone' : 'Camera';
  const embedded = isInEmbeddedFrame();
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return { msg: `${label} testing requires a secure HTTPS connection.`, policy: false };
  }
  if (isPolicyBlockedError(err)) {
    return {
      msg: `${label} is blocked in this embedded preview. Open this app in a full tab to test it.`,
      policy: true,
    };
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      msg: embedded
        ? `${label} access was blocked by the preview frame. Open in a full browser tab and allow access.`
        : `${label} permission denied. Allow access in your browser address bar, then retry.`,
      policy: embedded,
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return { msg: `No ${kind === 'mic' ? 'microphone' : 'camera'} detected on this device.`, policy: false };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return { msg: `${label} is busy in another app or tab.`, policy: false };
  }
  return { msg: `Could not access ${label.toLowerCase()}.`, policy: embedded };
}

const METER_BARS = 20;

export const DeviceCheckModal: React.FC<DeviceCheckModalProps> = ({
  open,
  onClose,
  defaultTab = 'mic',
  silentRoomNote = false,
}) => {
  const [tab, setTab] = useState<CheckTab>(defaultTab);
  const [micDevices, setMicDevices] = useState<MediaDeviceOption[]>([]);
  const [speakerDevices, setSpeakerDevices] = useState<MediaDeviceOption[]>([]);
  const [camDevices, setCamDevices] = useState<MediaDeviceOption[]>([]);

  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>('');
  const [selectedCamId, setSelectedCamId] = useState<string>('');

  // Mic state
  const [micTesting, setMicTesting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micPeak, setMicPeak] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [micErrorPolicy, setMicErrorPolicy] = useState(false);
  const [monitorOn, setMonitorOn] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordCountdown, setRecordCountdown] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [playingRecording, setPlayingRecording] = useState(false);

  // Speaker state
  const [speakerVolume, setSpeakerVolume] = useState(0.8);
  const [playingTone, setPlayingTone] = useState<'left' | 'right' | 'both' | null>(null);
  const [speakerTested, setSpeakerTested] = useState(false);
  const [speakerNotice, setSpeakerNotice] = useState<string | null>(null);

  // Camera state
  const [camTesting, setCamTesting] = useState(false);
  const [camMirrored, setCamMirrored] = useState(true);
  const [camResolution, setCamResolution] = useState<string | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [camErrorPolicy, setCamErrorPolicy] = useState(false);

  // Refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micMonitorGainRef = useRef<GainNode | null>(null);
  const micRafRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);

  const speakerCtxRef = useRef<AudioContext | null>(null);
  const speakerTimerRef = useRef<number | null>(null);

  const camStreamRef = useRef<MediaStream | null>(null);
  const camVideoRef = useRef<HTMLVideoElement | null>(null);

  const loadDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const mics: MediaDeviceOption[] = [];
      const speakers: MediaDeviceOption[] = [];
      const cams: MediaDeviceOption[] = [];
      list.forEach((d, idx) => {
        if (d.kind === 'audioinput') {
          mics.push({
            deviceId: d.deviceId,
            label: d.label || `Microphone ${mics.length + 1}`,
          });
        } else if (d.kind === 'audiooutput') {
          speakers.push({
            deviceId: d.deviceId,
            label: d.label || `Speaker ${speakers.length + 1}`,
          });
        } else if (d.kind === 'videoinput') {
          cams.push({
            deviceId: d.deviceId,
            label: d.label || `Camera ${cams.length + 1}`,
          });
        }
        void idx;
      });
      setMicDevices(mics);
      setSpeakerDevices(speakers);
      setCamDevices(cams);
      if (mics.length > 0) setSelectedMicId((prev) => prev || mics[0].deviceId);
      if (speakers.length > 0) setSelectedSpeakerId((prev) => prev || speakers[0].deviceId);
      if (cams.length > 0) setSelectedCamId((prev) => prev || cams[0].deviceId);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  const stopMicTest = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    setRecording(false);
    setRecordCountdown(0);

    if (micRafRef.current !== null) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (micMonitorGainRef.current) {
      try {
        micMonitorGainRef.current.disconnect();
      } catch {
        // ignore
      }
      micMonitorGainRef.current = null;
    }
    if (micAudioCtxRef.current) {
      micAudioCtxRef.current.close().catch(() => {});
      micAudioCtxRef.current = null;
    }
    stopStream(micStreamRef.current);
    micStreamRef.current = null;
    setMicTesting(false);
    setMonitorOn(false);
    setMicLevel(0);
  }, []);

  const stopSpeakerTest = useCallback(() => {
    if (speakerTimerRef.current !== null) {
      window.clearTimeout(speakerTimerRef.current);
      speakerTimerRef.current = null;
    }
    if (speakerCtxRef.current) {
      speakerCtxRef.current.close().catch(() => {});
      speakerCtxRef.current = null;
    }
    setPlayingTone(null);
  }, []);

  const stopCamTest = useCallback(() => {
    stopStream(camStreamRef.current);
    camStreamRef.current = null;
    if (camVideoRef.current) {
      camVideoRef.current.srcObject = null;
    }
    setCamTesting(false);
    setCamResolution(null);
  }, []);

  const cleanupAll = useCallback(() => {
    stopMicTest();
    stopSpeakerTest();
    stopCamTest();
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.src = '';
    }
    setPlayingRecording(false);
  }, [stopMicTest, stopSpeakerTest, stopCamTest]);

  // Reset on open/close
  useEffect(() => {
    if (open) {
      setTab(defaultTab);
      setMicError(null);
      setCamError(null);
      setSpeakerNotice(null);
      setMicPeak(0);
      loadDevices();
    } else {
      cleanupAll();
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultTab]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      cleanupAll();
    };
  }, [cleanupAll]);

  // Close with Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const startMicTest = useCallback(
    async (overrideDeviceId?: string) => {
      stopMicTest();
      setMicError(null);
      setMicErrorPolicy(false);
      setMicPeak(0);

      if (!navigator.mediaDevices?.getUserMedia) {
        setMicError('Your browser does not support microphone testing.');
        return;
      }

      const devId = overrideDeviceId ?? selectedMicId;
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              ...(devId ? { deviceId: { exact: devId } } : {}),
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        }
        micStreamRef.current = stream;
        setMicTesting(true);
        loadDevices();

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        micAudioCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const monitorGain = ctx.createGain();
        monitorGain.gain.value = 0;
        source.connect(monitorGain);
        monitorGain.connect(ctx.destination);
        micMonitorGainRef.current = monitorGain;

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) sum += data[i];
          const avg = sum / data.length / 255;
          const level = Math.min(1, avg * 2.8);
          setMicLevel(level);
          setMicPeak((p) => (level > p ? level : p));
          micRafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch (err) {
        const desc = describeError('mic', err);
        setMicError(desc.msg);
        setMicErrorPolicy(desc.policy);
      }
    },
    [selectedMicId, stopMicTest, loadDevices]
  );

  const toggleMonitor = () => {
    const next = !monitorOn;
    setMonitorOn(next);
    if (micMonitorGainRef.current && micAudioCtxRef.current) {
      micMonitorGainRef.current.gain.setTargetAtTime(
        next ? speakerVolume : 0,
        micAudioCtxRef.current.currentTime,
        0.04
      );
    }
  };

  useEffect(() => {
    if (monitorOn && micMonitorGainRef.current && micAudioCtxRef.current) {
      micMonitorGainRef.current.gain.setTargetAtTime(
        speakerVolume,
        micAudioCtxRef.current.currentTime,
        0.04
      );
    }
  }, [monitorOn, speakerVolume]);

  const handleRecordSample = async () => {
    if (recording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (!micStreamRef.current) {
      await startMicTest();
    }
    const stream = micStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setMicError('Voice clip recording is not supported in this browser.');
      return;
    }

    // Mute live monitor while recording to avoid echo
    if (monitorOn) {
      setMonitorOn(false);
      if (micMonitorGainRef.current && micAudioCtxRef.current) {
        micMonitorGainRef.current.gain.setValueAtTime(0, micAudioCtxRef.current.currentTime);
      }
    }

    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    recChunksRef.current = [];

    try {
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        if (recTimerRef.current !== null) {
          window.clearInterval(recTimerRef.current);
          recTimerRef.current = null;
        }
        setRecording(false);
        setRecordCountdown(0);
        if (recChunksRef.current.length > 0) {
          const blob = new Blob(recChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          const nextUrl = URL.createObjectURL(blob);
          setRecordedUrl(nextUrl);
          // Auto-play back once recorded so user immediately hears their mic!
          const el = playbackAudioRef.current;
          if (el) {
            el.src = nextUrl;
            el.volume = speakerVolume;
            applySinkId(el, selectedSpeakerId);
            el.play()
              .then(() => setPlayingRecording(true))
              .catch(() => {});
          }
        }
      };
      recorder.start();
      setRecording(true);
      setRecordCountdown(4);
      let remaining = 4;
      recTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        setRecordCountdown(Math.max(0, remaining));
        if (remaining <= 0) {
          if (recTimerRef.current !== null) {
            window.clearInterval(recTimerRef.current);
            recTimerRef.current = null;
          }
          if (recorder.state !== 'inactive') recorder.stop();
        }
      }, 1000);
    } catch {
      setMicError('Could not start voice test recording.');
    }
  };

  const applySinkId = (el: HTMLMediaElement, sinkId: string) => {
    if (!sinkId) return;
    const sinkEl = el as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
    if (typeof sinkEl.setSinkId === 'function') {
      sinkEl.setSinkId(sinkId).catch(() => {});
    }
  };

  const handlePlayRecording = () => {
    const el = playbackAudioRef.current;
    if (!el || !recordedUrl) return;
    if (playingRecording) {
      el.pause();
      el.currentTime = 0;
      setPlayingRecording(false);
      return;
    }
    el.src = recordedUrl;
    el.volume = speakerVolume;
    applySinkId(el, selectedSpeakerId);
    el.play()
      .then(() => setPlayingRecording(true))
      .catch(() => setSpeakerNotice('Tap again to allow audio playback.'));
  };

  const playSpeakerChime = useCallback(
    async (panMode: 'left' | 'right' | 'both') => {
      stopSpeakerTest();
      setSpeakerNotice(null);
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        speakerCtxRef.current = ctx;

        const sinkCtx = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
        if (selectedSpeakerId && typeof sinkCtx.setSinkId === 'function') {
          await sinkCtx.setSinkId(selectedSpeakerId).catch(() => {});
        }
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;
        const notes = panMode === 'left' ? [440, 554.37, 659.25] : panMode === 'right' ? [523.25, 659.25, 783.99] : [440, 554.37, 659.25, 880];
        const master = ctx.createGain();
        master.gain.setValueAtTime(Math.max(0.02, speakerVolume * 0.25), now);

        const panVal = panMode === 'left' ? -1 : panMode === 'right' ? 1 : 0;
        if (typeof ctx.createStereoPanner === 'function') {
          const panner = ctx.createStereoPanner();
          panner.pan.setValueAtTime(panVal, now);
          master.connect(panner);
          panner.connect(ctx.destination);
        } else {
          master.connect(ctx.destination);
        }

        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const startAt = now + i * 0.14;
          osc.frequency.setValueAtTime(freq, startAt);
          gain.gain.setValueAtTime(0.0001, startAt);
          gain.gain.exponentialRampToValueAtTime(0.9, startAt + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.65);
          osc.connect(gain);
          gain.connect(master);
          osc.start(startAt);
          osc.stop(startAt + 0.68);
        });

        setPlayingTone(panMode);
        setSpeakerTested(true);
        speakerTimerRef.current = window.setTimeout(() => {
          stopSpeakerTest();
        }, notes.length * 140 + 700);
      } catch {
        setSpeakerNotice('Could not play test chime in this browser.');
      }
    },
    [selectedSpeakerId, speakerVolume, stopSpeakerTest]
  );

  const startCamTest = useCallback(
    async (overrideDeviceId?: string) => {
      stopCamTest();
      setCamError(null);
      setCamErrorPolicy(false);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCamError('Your browser does not support camera testing.');
        return;
      }

      const devId = overrideDeviceId ?? selectedCamId;
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              ...(devId ? { deviceId: { exact: devId } } : { facingMode: 'user' }),
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        camStreamRef.current = stream;
        setCamTesting(true);
        loadDevices();
        const videoEl = camVideoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          videoEl.play().catch(() => {});
        }
        const track = stream.getVideoTracks()[0];
        const settings = track?.getSettings?.();
        if (settings?.width && settings?.height) {
          setCamResolution(`${settings.width} × ${settings.height}`);
        }
      } catch (err) {
        const desc = describeError('camera', err);
        setCamError(desc.msg);
        setCamErrorPolicy(desc.policy);
      }
    },
    [selectedCamId, stopCamTest, loadDevices]
  );

  // Bind cam stream whenever video element mounts after state update
  useEffect(() => {
    if (tab === 'camera' && camTesting && camStreamRef.current && camVideoRef.current) {
      const el = camVideoRef.current;
      if (el.srcObject !== camStreamRef.current) {
        el.srcObject = camStreamRef.current;
      }
      el.play().catch(() => {});
    }
  }, [tab, camTesting]);

  const handleTabSwitch = (nextTab: CheckTab) => {
    if (nextTab === tab) return;
    if (tab === 'mic' && nextTab !== 'mic') stopMicTest();
    if (tab === 'speaker' && nextTab !== 'speaker') stopSpeakerTest();
    if (tab === 'camera' && nextTab !== 'camera') stopCamTest();
    setTab(nextTab);
  };

  if (!open) return null;

  const micStatusLabel = !micTesting
    ? 'Click Start mic test and say something.'
    : micPeak < 0.04
      ? 'Listening… speak into your mic.'
      : micLevel > 0.92
        ? 'Very loud — move slightly back from the mic.'
        : 'Mic is picking up your voice clearly.';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <audio
        ref={playbackAudioRef}
        onEnded={() => setPlayingRecording(false)}
        className="hidden"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Test mic, speaker, and camera"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[24px] border border-white/12 bg-[#0d1017] text-white shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-[90dvh]"
      >
        {/* Header */}
        <header className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-base text-white tracking-[-0.015em]">
              Test audio &amp; video
            </h2>
            <p className="text-xs text-white/55 mt-0.5">
              Check your mic, speakers, and camera before or during a call.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close device test"
            className="h-8 w-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Clean Tab Bar */}
        <div className="px-4 sm:px-5 pt-3 border-b border-white/10 flex items-center gap-4 sm:gap-5 overflow-x-auto thin-scroll">
          {(
            [
              ['mic', 'Microphone', Mic],
              ['speaker', 'Speakers', Volume2],
              ['camera', 'Camera', Camera],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabSwitch(id)}
                className={`relative pb-3 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer border-b-2 whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-white border-emerald-400'
                    : 'text-white/55 hover:text-white border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto thin-scroll space-y-4">
          {/* ─── MICROPHONE TEST ─────────────────────────────────── */}
          {tab === 'mic' && (
            <div className="space-y-4">
              {silentRoomNote && (
                <div className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-[11px] text-white/75 flex items-center gap-2">
                  <MicOff className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <span>
                    Local test only — microphones stay muted inside Study Server rooms.
                  </span>
                </div>
              )}

              {micDevices.length > 0 && (
                <div className="space-y-1.5">
                  <label htmlFor="test-mic-select" className="text-[11px] font-semibold text-white/70">
                    Input device
                  </label>
                  <select
                    id="test-mic-select"
                    value={selectedMicId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedMicId(nextId);
                      if (micTesting) startMicTest(nextId);
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/12 text-xs text-white focus:outline-none focus:border-emerald-400/60"
                  >
                    {micDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId} className="bg-[#0d1017] text-white">
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Live Segmented Level Meter */}
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-white/85 inline-flex items-center gap-1.5">
                    {micTesting && micPeak >= 0.04 && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>{micStatusLabel}</span>
                  </span>
                  <span className="font-mono text-[11px] text-white/50 tabular-nums">
                    {Math.round(micLevel * 100)}%
                  </span>
                </div>

                <div className="flex items-center gap-1 h-7">
                  {Array.from({ length: METER_BARS }).map((_, idx) => {
                    const threshold = (idx + 1) / METER_BARS;
                    const lit = micTesting && micLevel >= threshold * 0.85;
                    const barColor =
                      idx >= 16 ? 'bg-rose-400' : idx >= 12 ? 'bg-amber-400' : 'bg-emerald-400';
                    return (
                      <span
                        key={idx}
                        className={`flex-1 rounded-full transition-all duration-75 ${
                          lit ? `${barColor} h-7` : 'bg-white/12 h-2.5'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {micError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-300" />
                    <span>{micError}</span>
                  </span>
                  {micErrorPolicy && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-full bg-white text-black text-[11px] font-semibold"
                    >
                      Open full tab
                    </a>
                  )}
                </div>
              )}

              {/* Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => (micTesting ? stopMicTest() : startMicTest())}
                  className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    micTesting
                      ? 'bg-rose-500/20 border border-rose-400/40 text-rose-100 hover:bg-rose-500/30'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-[#04140d]'
                  }`}
                >
                  {micTesting ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{micTesting ? 'Stop mic test' : 'Start mic test'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRecordSample}
                  className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    recording
                      ? 'bg-amber-500 text-black border-amber-400'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/15 text-white'
                  }`}
                >
                  {recording ? (
                    <>
                      <Square className="w-3 h-3" />
                      <span>Recording ({recordCountdown}s)…</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Record 4s &amp; hear</span>
                    </>
                  )}
                </button>

                {micTesting && (
                  <button
                    type="button"
                    onClick={toggleMonitor}
                    title="Live monitor (use headphones to avoid echo)"
                    className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                      monitorOn
                        ? 'bg-sky-500/25 border-sky-400/50 text-sky-100'
                        : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-white/80'
                    }`}
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    <span>{monitorOn ? 'Monitor on' : 'Live monitor'}</span>
                  </button>
                )}
              </div>

              {recordedUrl && (
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/25 flex items-center justify-between gap-2 text-xs">
                  <span className="text-emerald-100 font-medium">
                    Test clip ready
                  </span>
                  <button
                    type="button"
                    onClick={handlePlayRecording}
                    className="h-7 px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#04140d] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {playingRecording ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{playingRecording ? 'Stop' : 'Play clip'}</span>
                  </button>
                </div>
              )}

              {monitorOn && (
                <p className="text-[11px] text-amber-200/85">
                  Headphones recommended while Live monitor is enabled to prevent echo.
                </p>
              )}
            </div>
          )}

          {/* ─── SPEAKER TEST ────────────────────────────────────── */}
          {tab === 'speaker' && (
            <div className="space-y-4">
              {speakerDevices.length > 0 && (
                <div className="space-y-1.5">
                  <label htmlFor="test-speaker-select" className="text-[11px] font-semibold text-white/70">
                    Output device
                  </label>
                  <select
                    id="test-speaker-select"
                    value={selectedSpeakerId}
                    onChange={(e) => setSelectedSpeakerId(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/12 text-xs text-white focus:outline-none focus:border-emerald-400/60"
                  >
                    {speakerDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId} className="bg-[#0d1017] text-white">
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-white/85 inline-flex items-center gap-1.5">
                    {speakerTested && !playingTone && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>
                      {playingTone
                        ? `Playing ${playingTone === 'both' ? 'stereo' : playingTone} chime…`
                        : 'Play a test chime to verify your speakers or headphones.'}
                    </span>
                  </span>
                </div>

                {/* Output volume slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-white/60">
                    <span>Test volume</span>
                    <span className="font-mono tabular-nums">{Math.round(speakerVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={speakerVolume}
                    onChange={(e) => setSpeakerVolume(Number(e.target.value))}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>

                {/* Left / Stereo / Right buttons */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['left', 'Left'],
                      ['both', 'Stereo chime'],
                      ['right', 'Right'],
                    ] as const
                  ).map(([mode, label]) => {
                    const active = playingTone === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => (active ? stopSpeakerTest() : playSpeakerChime(mode))}
                        className={`h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-500 text-[#04140d] shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                            : mode === 'both'
                              ? 'bg-white text-black hover:bg-neutral-200'
                              : 'bg-white/[0.08] border border-white/12 text-white hover:bg-white/[0.15]'
                        }`}
                      >
                        <Volume2 className={`w-3.5 h-3.5 ${active ? 'animate-pulse' : ''}`} />
                        <span>{active ? 'Stop' : label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {speakerNotice && (
                <p className="text-xs text-amber-200">{speakerNotice}</p>
              )}

              <p className="text-[11px] text-white/50 leading-relaxed">
                If you don&apos;t hear the chime, check your device volume, make sure the tab isn&apos;t muted, and confirm Bluetooth headphones are connected.
              </p>
            </div>
          )}

          {/* ─── CAMERA TEST ─────────────────────────────────────── */}
          {tab === 'camera' && (
            <div className="space-y-4">
              {camDevices.length > 0 && (
                <div className="space-y-1.5">
                  <label htmlFor="test-cam-select" className="text-[11px] font-semibold text-white/70">
                    Camera device
                  </label>
                  <select
                    id="test-cam-select"
                    value={selectedCamId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedCamId(nextId);
                      if (camTesting) startCamTest(nextId);
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/12 text-xs text-white focus:outline-none focus:border-emerald-400/60"
                  >
                    {camDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId} className="bg-[#0d1017] text-white">
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Preview Stage */}
              <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-white/12 flex items-center justify-center">
                {camTesting ? (
                  <>
                    <video
                      ref={camVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${camMirrored ? 'scale-x-[-1]' : ''}`}
                    />
                    {camResolution && (
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-[10px] font-mono text-white/90">
                        {camResolution}
                      </span>
                    )}
                  </>
                ) : (
                  <div className="text-center space-y-2 p-6">
                    <div className="w-11 h-11 mx-auto rounded-full bg-white/[0.07] border border-white/12 flex items-center justify-center text-white/50">
                      <Camera className="w-5 h-5" />
                    </div>
                    <p className="text-xs text-white/60">
                      Camera preview is off. Start test to check framing and lighting.
                    </p>
                  </div>
                )}
              </div>

              {camError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-300" />
                    <span>{camError}</span>
                  </span>
                  {camErrorPolicy && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-full bg-white text-black text-[11px] font-semibold"
                    >
                      Open full tab
                    </a>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => (camTesting ? stopCamTest() : startCamTest())}
                  className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    camTesting
                      ? 'bg-rose-500/20 border border-rose-400/40 text-rose-100 hover:bg-rose-500/30'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-[#04140d]'
                  }`}
                >
                  {camTesting ? <Square className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                  <span>{camTesting ? 'Stop camera test' : 'Start camera test'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCamMirrored((m) => !m)}
                  className="h-9 px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  <span>{camMirrored ? 'Mirrored' : 'Normal'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="px-5 py-3 border-t border-white/10 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
};
