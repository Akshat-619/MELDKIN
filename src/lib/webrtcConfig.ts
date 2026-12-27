export function buildRtcConfig(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:openrelay.metered.ca:80' },
  ];

  // Prefer user-configured private TURN credentials when provided via env vars.
  const turnUrl = (import.meta.env.VITE_TURN_URL as string | undefined)?.trim();
  if (turnUrl) {
    const turnEntry: RTCIceServer = {
      urls: turnUrl
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean),
    };
    const turnUser = (import.meta.env.VITE_TURN_USERNAME as string | undefined)?.trim();
    const turnCred = (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)?.trim();
    if (turnUser) turnEntry.username = turnUser;
    if (turnCred) turnEntry.credential = turnCred;
    iceServers.push(turnEntry);
  } else {
    // Public Metered Open Relay TURN/TURNS fallback so peers behind strict Wi-Fi,
    // mobile CGNAT (4G/5G), and symmetric NATs can connect audio and video.
    iceServers.push(
      {
        urls: [
          'turn:openrelay.metered.ca:80',
          'turn:openrelay.metered.ca:443',
          'turn:openrelay.metered.ca:443?transport=tcp',
        ],
        username: 'openrelayproject',
        credential: 'openrelayproject',
      },
      {
        urls: [
          'turns:openrelay.metered.ca:443',
          'turns:openrelay.metered.ca:443?transport=tcp',
        ],
        username: 'openrelayproject',
        credential: 'openrelayproject',
      }
    );
  }

  return {
    iceServers,
    iceCandidatePoolSize: 6,
    iceTransportPolicy: 'all',
  };
}

export const SHARED_RTC_CONFIG: RTCConfiguration = buildRtcConfig();

export function isInEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function isPolicyBlockedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('permissions policy') ||
    msg.includes('disallowed') ||
    msg.includes('feature policy') ||
    msg.includes('permission denied by system') ||
    msg.includes('not allowed by the user agent')
  );
}
