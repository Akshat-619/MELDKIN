import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  HeadphoneOff,
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneOff,
  RefreshCw,
  Settings2,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import type { DmCallRecord } from '../../hooks/useDmCall';
import type { UserProfile } from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { MediaStreamTile, RemoteAudioSink } from '../common/MediaStreamTile';
import { DeviceCheckModal } from '../common/DeviceCheckModal';

interface DmCallOverlayProps {
  uid: string | null;
  user: UserProfile;
  incomingCall: DmCallRecord | null;
  activeCall: DmCallRecord | null;
  minimized: boolean;
  onSetMinimized: (next: boolean) => void;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStream: MediaStream | null;
  connectionState: RTCPeerConnectionState;
  mediaTick?: number;
  micMuted: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  deafened: boolean;
  isSpeaking: boolean;
  audioLevel: number;
  callSeconds: number;
  mediaError: string | null;
  mediaErrorIsPolicy: boolean;
  onAccept: (call: DmCallRecord) => void;
  onDecline: (call: DmCallRecord) => void;
  onEnd: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onToggleDeafen: () => void;
  onRetryConnection: () => void;
  onClearError: () => void;
}

function formatCallTimer(totalSecs: number): string {
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const DmCallOverlay: React.FC<DmCallOverlayProps> = ({
  uid,
  user,
  incomingCall,
  activeCall,
  minimized,
  onSetMinimized,
  localStream,
  screenStream,
  remoteStream,
  connectionState,
  mediaTick = 0,
  micMuted,
  cameraOn,
  screenSharing,
  deafened,
  isSpeaking,
  audioLevel,
  callSeconds,
  mediaError,
  mediaErrorIsPolicy,
  onAccept,
  onDecline,
  onEnd,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onToggleDeafen,
  onRetryConnection,
  onClearError,
}) => {
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioUnlockSignal, setAudioUnlockSignal] = useState(0);
  const [deviceTestOpen, setDeviceTestOpen] = useState(false);

  useEffect(() => {
    setAudioBlocked(false);
  }, [activeCall?.id]);

  // Read mediaTick so track mute/unmute updates showRemoteVideo right away
  void mediaTick;

  // 1. Incoming Call Floating Banner
  if (incomingCall && !activeCall) {
    const isVideo = incomingCall.mode === 'video';
    return (
      <div
        role="alertdialog"
        aria-label={`Incoming ${isVideo ? 'video' : 'voice'} call from ${incomingCall.callerName}`}
        className="fixed top-[max(1rem,env(safe-area-inset-top))] right-3 left-3 sm:left-auto sm:right-4 z-[70] sm:w-[340px] rounded-[24px] bg-[#0e1017]/95 backdrop-blur-xl border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.65)] p-4 text-white"
      >
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            <span
              aria-hidden="true"
              className="absolute -inset-1.5 rounded-full border border-emerald-400/50 animate-ping"
            />
            <Avatar
              name={incomingCall.callerName}
              initials={incomingCall.callerInitials}
              src={incomingCall.callerAvatar}
              toneClass={incomingCall.callerTone}
              size="lg"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display font-semibold text-sm text-white truncate">
              {incomingCall.callerName}
            </p>
            <p className="text-xs text-emerald-300 inline-flex items-center gap-1.5 mt-0.5">
              {isVideo ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
              <span>Incoming {isVideo ? 'video' : 'voice'} call...</span>
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onDecline(incomingCall)}
            className="flex-1 h-10 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Decline</span>
          </button>
          <button
            type="button"
            onClick={() => onAccept(incomingCall)}
            className="flex-1 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#04140d] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {isVideo ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
            <span>Accept</span>
          </button>
        </div>
      </div>
    );
  }

  if (!activeCall || !uid) return null;

  const isCaller = activeCall.callerId === uid;
  const peerName = isCaller ? activeCall.calleeName : activeCall.callerName;
  const peerInitials = isCaller ? activeCall.calleeInitials : activeCall.callerInitials;
  const peerTone = isCaller ? activeCall.calleeTone : activeCall.callerTone;
  const peerAvatar = isCaller ? activeCall.calleeAvatar : activeCall.callerAvatar;
  const peerVideoOn = isCaller ? activeCall.calleeVideoOn : activeCall.callerVideoOn;
  const peerMuted = isCaller ? activeCall.calleeMuted : activeCall.callerMuted;
  const peerScreenSharing = isCaller ? activeCall.calleeScreenSharing : activeCall.callerScreenSharing;

  const hasRemoteVideoTrack = Boolean(
    remoteStream?.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const hasUnmutedRemoteVideo = Boolean(
    remoteStream?.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted)
  );
  const showRemoteVideo =
    activeCall.status === 'accepted' &&
    hasRemoteVideoTrack &&
    (peerVideoOn || peerScreenSharing || hasUnmutedRemoteVideo);

  const isRinging = activeCall.status === 'ringing';
  const isFailed = connectionState === 'failed';
  const isDisconnected = connectionState === 'disconnected';
  const selfPreviewStream = screenSharing && screenStream ? screenStream : localStream;
  const showSelfPreview = Boolean(selfPreviewStream && (cameraOn || screenSharing));
  const speakingPulse = Math.min(1, audioLevel * 1.4);

  // 2. Persistent audio sink stays mounted across minimized & expanded views
  const remoteAudioElement = (
    <RemoteAudioSink
      stream={remoteStream}
      muted={deafened}
      unlockSignal={audioUnlockSignal}
      onBlockedChange={setAudioBlocked}
    />
  );

  // 3. Minimized Floating Picture-in-Picture Pill
  if (minimized) {
    return (
      <>
        {remoteAudioElement}
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] sm:bottom-4 right-3 sm:right-4 z-[68] w-[min(264px,calc(100vw-1.5rem))] rounded-2xl bg-[#0d0f16]/95 backdrop-blur-xl border border-white/15 shadow-[0_18px_48px_rgba(0,0,0,0.65)] overflow-hidden text-white">
          {remoteStream && showRemoteVideo && (
            <MediaStreamTile
              stream={remoteStream}
              videoOnly
              fit={peerScreenSharing ? 'contain' : 'cover'}
              className="w-full aspect-video bg-black"
            />
          )}
          {audioBlocked && !deafened && (
            <button
              type="button"
              onClick={() => setAudioUnlockSignal((n) => n + 1)}
              className="w-full py-1.5 px-3 bg-emerald-500 hover:bg-emerald-400 text-[#04140d] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Enable audio</span>
            </button>
          )}
          <div className="p-3 flex items-center gap-2.5">
            {!showRemoteVideo && (
              <Avatar
                name={peerName}
                initials={peerInitials}
                src={peerAvatar}
                toneClass={peerTone}
                size="sm"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{peerName}</p>
              <p className="text-[11px] font-mono text-emerald-300 tabular-nums">
                {isRinging ? 'Ringing...' : formatCallTimer(callSeconds)}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onToggleMic}
                aria-label={micMuted ? 'Unmute mic' : 'Mute mic'}
                className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                {micMuted ? <MicOff className="w-3.5 h-3.5 text-rose-300" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => onSetMinimized(false)}
                aria-label="Expand call"
                className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onEnd}
                aria-label="End call"
                className="h-8 w-8 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // 4. Full Studio Call Stage Modal
  return (
    <>
      {remoteAudioElement}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Call with ${peerName}`}
        className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-5 bg-black/75 backdrop-blur-sm"
      >
      <div className="relative w-full max-w-4xl h-[90dvh] sm:h-[600px] max-h-[92dvh] rounded-[24px] sm:rounded-[28px] overflow-hidden bg-gradient-to-br from-[#0e1118] via-[#090b10] to-[#06070b] border border-white/12 shadow-[0_32px_90px_rgba(0,0,0,0.85)] flex flex-col text-white">
        {/* Ambient backdrop lighting */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.5) 0%, transparent 70%)' }}
        />

        {/* Floating Top Bar */}
        <header className="relative z-20 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/12 text-[11px] font-semibold">
              <span
                className={`h-2 w-2 rounded-full ${
                  isRinging ? 'bg-amber-400 animate-ping' : isFailed ? 'bg-rose-400' : 'bg-emerald-400 animate-pulse'
                }`}
              />
              <span className="truncate max-w-[140px] sm:max-w-none">{peerName}</span>
            </span>
            <span className="text-[11px] font-mono text-white/60 tabular-nums">
              {isRinging ? 'Ringing...' : formatCallTimer(callSeconds)}
            </span>
            {peerMuted && !isRinging && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/50 border border-white/10 text-[10px] text-rose-300">
                <MicOff className="w-3 h-3" />
                Muted
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {audioBlocked && !deafened && (
              <button
                type="button"
                onClick={() => setAudioUnlockSignal((n) => n + 1)}
                className="h-8 px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#04140d] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Enable audio</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDeviceTestOpen(true)}
              title="Test mic, speakers & camera"
              aria-label="Test mic, speakers, and camera"
              className="h-8 w-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/12 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSetMinimized(true)}
              title="Minimize call"
              aria-label="Minimize call"
              className="h-8 w-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/12 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Optional media error notice */}
        {mediaError && (
          <div className="relative z-20 mx-4 sm:mx-5 px-3.5 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
            <span className="inline-flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="truncate">{mediaError}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {mediaErrorIsPolicy && (
                <a
                  href={`${window.location.origin}/messages`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-full bg-white text-black text-[11px] font-semibold"
                >
                  Open full tab
                </a>
              )}
              <button
                type="button"
                onClick={onClearError}
                aria-label="Dismiss error"
                className="p-0.5 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Main Remote Stage */}
        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center overflow-hidden px-4 sm:px-6 pb-24 pt-2">
          <div className="relative w-full h-full rounded-[24px] overflow-hidden border border-white/10 bg-[#0d1018] flex items-center justify-center">
            {remoteStream && showRemoteVideo && (
              <MediaStreamTile
                stream={remoteStream}
                videoOnly
                fit={peerScreenSharing ? 'contain' : 'cover'}
                className="w-full h-full"
              />
            )}

            {!showRemoteVideo && (
              <div className="flex flex-col items-center justify-center text-center p-6 gap-4">
                <div className="relative flex items-center justify-center">
                  {(isRinging || (!isFailed && connectionState !== 'connected')) && (
                    <span
                      aria-hidden="true"
                      className="absolute h-32 w-32 rounded-full border border-emerald-400/35 animate-ping"
                    />
                  )}
                  <div className="relative rounded-full ring-2 ring-white/15">
                    <Avatar
                      name={peerName}
                      initials={peerInitials}
                      src={peerAvatar}
                      toneClass={peerTone}
                      size="xl"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="font-display font-semibold text-xl text-white tracking-[-0.015em]">
                    {peerName}
                  </p>
                  <p className="text-xs text-white/60">
                    {isRinging
                      ? isCaller
                        ? `Calling (${activeCall.mode})...`
                        : 'Connecting...'
                      : isFailed
                        ? 'Could not connect media'
                        : isDisconnected
                          ? 'Reconnecting...'
                          : peerScreenSharing
                            ? 'Starting screen share...'
                            : peerVideoOn
                              ? 'Starting video...'
                              : remoteStream
                                ? peerMuted
                                  ? 'Muted'
                                  : 'Voice connected'
                                : 'Connecting audio & video...'}
                  </p>
                </div>
                {(isFailed || isDisconnected) && !isRinging && (
                  <button
                    type="button"
                    onClick={onRetryConnection}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold text-white cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry connection</span>
                  </button>
                )}
              </div>
            )}

            {/* Self PiP Corner Preview */}
            {showSelfPreview && selfPreviewStream && (
              <div
                className={`absolute bottom-3.5 right-3.5 w-[124px] sm:w-[176px] aspect-video rounded-2xl overflow-hidden bg-black border shadow-2xl transition-all ${
                  isSpeaking && !micMuted
                    ? 'border-emerald-400/90 shadow-[0_0_24px_rgba(16,185,129,0.35)]'
                    : 'border-white/20'
                }`}
              >
                <MediaStreamTile
                  stream={selfPreviewStream}
                  muted
                  mirror={!screenSharing}
                  fit={screenSharing ? 'contain' : 'cover'}
                  className="w-full h-full"
                />
                <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-[10px] font-medium text-white">
                  {screenSharing ? 'Your screen' : 'You'}
                </span>
              </div>
            )}

            {!showSelfPreview && (
              <div
                className="absolute bottom-3.5 right-3.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15"
                style={{
                  boxShadow:
                    isSpeaking && !micMuted
                      ? `0 0 ${12 + speakingPulse * 14}px rgba(16,185,129,0.4)`
                      : undefined,
                }}
              >
                <Avatar
                  name={user.name}
                  initials={user.initials}
                  src={user.avatarUrl || undefined}
                  toneClass="bg-teal-800 text-white"
                  size="sm"
                />
                <span className="text-[11px] font-medium text-white/90">You</span>
              </div>
            )}
          </div>
        </div>

        {/* Floating Glass Hardware Control Dock */}
        <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex justify-center px-3">
          <div className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 p-1.5 rounded-full bg-[#101218]/90 backdrop-blur-xl border border-white/15 shadow-[0_16px_44px_rgba(0,0,0,0.65)]">
            <button
              type="button"
              onClick={onToggleMic}
              title={micMuted ? 'Unmute mic' : 'Mute mic'}
              aria-label={micMuted ? 'Unmute mic' : 'Mute mic'}
              className={`h-11 px-4 rounded-full inline-flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                !micMuted
                  ? 'bg-white text-black hover:bg-neutral-200'
                  : 'bg-white/[0.1] border border-white/15 text-white hover:bg-white/[0.16]'
              }`}
            >
              {micMuted ? <MicOff className="w-4 h-4 text-rose-300" /> : <Mic className="w-4 h-4" />}
              <span className="hidden sm:inline">{micMuted ? 'Muted' : 'Mic'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleDeafen}
              title={deafened ? 'Undeafen audio' : 'Deafen audio'}
              aria-label={deafened ? 'Undeafen audio' : 'Deafen audio'}
              className={`h-11 w-11 rounded-full inline-flex items-center justify-center border transition-colors cursor-pointer ${
                deafened
                  ? 'bg-rose-500/20 border-rose-400/45 text-rose-200'
                  : 'bg-white/[0.08] border-white/12 text-white/85 hover:bg-white/[0.14]'
              }`}
            >
              {deafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleCamera}
              title={cameraOn ? 'Turn off camera' : 'Turn on camera'}
              aria-label={cameraOn ? 'Turn off camera' : 'Turn on camera'}
              className={`h-11 px-4 rounded-full inline-flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                cameraOn
                  ? 'bg-white text-black hover:bg-neutral-200'
                  : 'bg-white/[0.08] border border-white/12 text-white/85 hover:bg-white/[0.14]'
              }`}
            >
              {cameraOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              <span className="hidden sm:inline">{cameraOn ? 'Cam on' : 'Camera'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleScreenShare}
              title={screenSharing ? 'Stop sharing' : 'Share screen'}
              aria-label={screenSharing ? 'Stop sharing' : 'Share screen'}
              className={`h-11 px-3.5 rounded-full inline-flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                screenSharing
                  ? 'bg-emerald-500 text-[#04140d] hover:bg-emerald-400'
                  : 'bg-white/[0.08] border border-white/12 text-white/85 hover:bg-white/[0.14]'
              }`}
            >
              <MonitorUp className="w-4 h-4" />
              <span className="hidden sm:inline">{screenSharing ? 'Sharing' : 'Share'}</span>
            </button>

            <button
              type="button"
              onClick={onEnd}
              title="End call"
              aria-label="End call"
              className="h-11 px-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span className="hidden sm:inline">{isRinging ? 'Cancel' : 'End'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
    <DeviceCheckModal
      open={deviceTestOpen}
      onClose={() => setDeviceTestOpen(false)}
    />
    </>
  );
};
