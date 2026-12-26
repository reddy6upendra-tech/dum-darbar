import { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { audioEngine } from '../../audio/AudioEngine';

export function SoundControls() {
  const [muted, setMuted] = useState(audioEngine.isMuted());
  return (
    <button
      type="button"
      onClick={() => setMuted(audioEngine.toggleMute())}
      title={muted ? 'Unmute game audio' : 'Mute game audio'}
      className="deccan-glass flex h-9 w-9 items-center justify-center rounded-xl text-[#F6BC46] transition hover:scale-105 active:scale-95"
      aria-label={muted ? 'Unmute audio' : 'Mute audio'}
    >
      {muted ? <VolumeX className="h-4 w-4 text-[#F6E9D2]/65" /> : <Volume2 className="h-4 w-4" />}
    </button>
  );
}
