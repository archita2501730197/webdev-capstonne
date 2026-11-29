import { useEffect, useRef, useState } from 'react';
import { useChat } from '../context/ChatContext';
import { MicIcon, MicOffIcon, PhoneIcon, VideoIcon } from './Icons';
import { formatDuration, getAvatarColor, getInitials } from '../utils/chatHelpers';

export default function CallOverlay() {
  const {
    callState,
    localStreamRef,
    remoteStreamRef,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
  } = useChat();

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, [callState, localStreamRef, remoteStreamRef]);

  useEffect(() => {
    if (callState?.status !== 'connected') {
      setElapsed(0);
      return undefined;
    }
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - (callState.connectedAt || Date.now())) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [callState?.status, callState?.connectedAt]);

  if (!callState) return null;

  const isVideo = callState.callType === 'video';
  const statusLabel =
    callState.status === 'incoming'
      ? `Incoming ${callState.callType} call…`
      : callState.status === 'calling'
      ? 'Ringing…'
      : formatDuration(elapsed);

  return (
    <div className="call-overlay" role="dialog" aria-modal="true" aria-label="Call window">
      <div className="call-card">
        <div
          className="avatar"
          style={{
            width: 68,
            height: 68,
            fontSize: 24,
            background: getAvatarColor(callState.peer?.name),
          }}
        >
          {getInitials(callState.peer?.name)}
        </div>
        <div style={{ textAlign: 'center' }}>
          <h2 className="display-heading" style={{ fontSize: 22 }}>
            {callState.peer?.name || 'Classmate'}
          </h2>
          <p className="mono-label" style={{ marginTop: 4 }}>
            {statusLabel}
          </p>
        </div>

        {isVideo ? (
          <div className="call-videos">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="call-video-remote"
            />
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="call-video-local"
            />
          </div>
        ) : (
          <audio ref={remoteVideoRef} autoPlay />
        )}

        <div className="call-controls">
          {callState.status === 'incoming' ? (
            <>
              <button
                type="button"
                className="call-btn accept"
                onClick={acceptCall}
                aria-label="Accept call"
              >
                <PhoneIcon size={20} />
              </button>
              <button
                type="button"
                className="call-btn hangup"
                onClick={rejectCall}
                aria-label="Reject call"
              >
                <PhoneIcon size={20} />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="call-btn"
                onClick={toggleMute}
                aria-label={callState.muted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {callState.muted ? <MicOffIcon size={20} /> : <MicIcon size={20} />}
              </button>
              {isVideo && (
                <button
                  type="button"
                  className="call-btn"
                  onClick={toggleCamera}
                  aria-label="Toggle camera"
                >
                  <VideoIcon size={20} />
                </button>
              )}
              <button
                type="button"
                className="call-btn hangup"
                onClick={endCall}
                aria-label="End call"
              >
                <PhoneIcon size={20} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
