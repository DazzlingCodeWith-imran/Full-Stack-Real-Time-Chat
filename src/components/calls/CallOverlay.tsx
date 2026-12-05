import React, { useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
} from 'lucide-react';
import { useRealtime } from '../../context/RealtimeContext';
import { useChatStore } from '../../store/useChatStore';
import { formatDuration } from '../../utils/formatters';
import { Avatar } from '../common/Avatar';

const VideoFeed: React.FC<{
  stream: MediaStream;
  muted?: boolean;
  className?: string;
}> = ({ stream, muted = false, className = '' }) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={className}
    />
  );
};

export const CallOverlay: React.FC = () => {
  const activeCall = useChatStore((s) => s.activeCall);
  const {
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    switchCamera,
    localStream,
    remotePeers,
    isMicMuted,
    isCamOff,
    callDurationSec,
  } = useRealtime();

  if (!activeCall) return null;

  const primaryPeer = activeCall.isCaller ? activeCall.peerUsers[0] : activeCall.caller;
  const isVideo = activeCall.callType === 'video';

  if (activeCall.status === 'incoming') {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 text-white p-8 text-center space-y-6 shadow-2xl">
          <div className="flex flex-col items-center">
            <Avatar src={primaryPeer?.avatar} name={primaryPeer?.name || 'Caller'} size="xl" />
            <h3 className="mt-4 font-display text-xl font-bold">{primaryPeer?.name}</h3>
            <p className="text-sm text-slate-400 mt-1">
              Incoming {isVideo ? 'video' : 'audio'} call...
            </p>
          </div>

          <div className="flex items-center justify-center gap-6 pt-2">
            <button
              type="button"
              onClick={rejectCall}
              className="h-14 w-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-colors shadow-lg"
              title="Decline"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={acceptCall}
              className="h-14 w-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition-colors shadow-lg"
              title="Accept"
            >
              {isVideo ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col">
      {/* Top Status Bar */}
      <div className="px-6 py-4 flex items-center justify-between border-b border-white/10">
        <div>
          <h3 className="font-display font-semibold text-base">
            {primaryPeer?.name || 'Call'}
          </h3>
          <p className="text-xs text-slate-400 font-mono">
            {activeCall.status === 'calling'
              ? 'Ringing...'
              : formatDuration(callDurationSec)}
          </p>
        </div>
      </div>

      {/* Media Stage */}
      <div className="flex-1 relative flex items-center justify-center p-6 overflow-hidden">
        {isVideo && remotePeers.length > 0 ? (
          <div className="grid gap-4 w-full h-full max-w-5xl place-items-center grid-cols-1 md:grid-cols-2">
            {remotePeers.map((peer) => (
              <div
                key={peer.userId}
                className="relative w-full h-full min-h-[260px] rounded-2xl overflow-hidden bg-slate-900 border border-white/10"
              >
                <VideoFeed stream={peer.stream} className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center text-center space-y-4">
            <Avatar src={primaryPeer?.avatar} name={primaryPeer?.name || 'Peer'} size="xl" />
            <div className="text-lg font-display font-semibold">{primaryPeer?.name}</div>
            <div className="text-sm text-slate-400 font-mono">
              {activeCall.status === 'calling'
                ? 'Calling...'
                : formatDuration(callDurationSec)}
            </div>
            {remotePeers.map((peer) => (
              <audio
                key={peer.userId}
                autoPlay
                ref={(el) => {
                  if (el && el.srcObject !== peer.stream) {
                    el.srcObject = peer.stream;
                  }
                }}
              />
            ))}
          </div>
        )}

        {/* Local Self-View PIP */}
        {isVideo && localStream && !isCamOff && (
          <div className="absolute bottom-6 right-6 w-40 sm:w-52 aspect-video rounded-xl overflow-hidden border border-white/20 bg-slate-900 shadow-2xl">
            <VideoFeed stream={localStream} muted className="w-full h-full object-cover" />
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="px-6 py-5 border-t border-white/10 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={toggleMute}
          className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
            isMicMuted ? 'bg-rose-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {isVideo && (
          <>
            <button
              type="button"
              onClick={toggleCamera}
              className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                isCamOff ? 'bg-rose-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-white'
              }`}
              title={isCamOff ? 'Turn camera on' : 'Turn camera off'}
            >
              {isCamOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={switchCamera}
              className="h-12 w-12 rounded-full bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center transition-colors"
              title="Switch camera"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={endCall}
          className="h-12 px-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm flex items-center gap-2 transition-colors"
        >
          <PhoneOff className="w-5 h-5" />
          End call
        </button>
      </div>
    </div>
  );
};
