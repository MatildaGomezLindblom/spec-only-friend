import { useState, useEffect, useImperativeHandle, forwardRef } from 'react';
import './Pet.css';

interface PetState {
  x: number;
  y: number;
  direction: number;
  isIdle: boolean;
  isHappy: boolean;
}

export interface PetRef {
  setSpeech: (text: string) => void;
  clearSpeech: () => void;
  getSpeechState: () => { text: string; visible: boolean };
}

interface PetProps {
  speechText?: string;
  showSpeech?: boolean;
}

const Pet = forwardRef<PetRef, PetProps>(
  ({ speechText: propSpeechText, showSpeech: propShowSpeech }, ref) => {
    const [petState, setPetState] = useState<PetState>({
      x: 0,
      y: 0,
      direction: 1,
      isIdle: true,
      isHappy: false,
    });

    const [clickCount, setClickCount] = useState(0);
    const [speechText, setSpeechText] = useState<string>(propSpeechText || '');
    const [showSpeechBubble, setShowSpeechBubble] = useState(
      propShowSpeech || false,
    );

    // Update state when props change
    useEffect(() => {
      if (propSpeechText !== undefined) {
        setSpeechText(propSpeechText);
      }
    }, [propSpeechText]);

    useEffect(() => {
      if (propShowSpeech !== undefined) {
        setShowSpeechBubble(propShowSpeech);
      }
    }, [propShowSpeech]);

    // Expose methods via ref
    useImperativeHandle(ref, () => ({
      setSpeech: (text: string) => {
        console.log('Setting speech:', text);
        setSpeechText(text);
        setShowSpeechBubble(true);
      },
      clearSpeech: () => {
        setShowSpeechBubble(false);
        setSpeechText('');
      },
      getSpeechState: () => ({
        text: speechText,
        visible: showSpeechBubble,
      }),
    }));

  useEffect(() => {
    // Idle animation - gentle floating
    const idleInterval = setInterval(() => {
      setPetState((prev) => ({
        ...prev,
        y: Math.sin(Date.now() / 1000) * 5,
      }));
    }, 50);

    // Random direction changes
    const directionInterval = setInterval(() => {
      setPetState((prev) => ({
        ...prev,
        direction: Math.random() > 0.5 ? 1 : -1,
      }));
    }, 3000);

    return () => {
      clearInterval(idleInterval);
      clearInterval(directionInterval);
    };
  }, []);

  const handleClick = () => {
    setClickCount((prev) => prev + 1);
    setPetState((prev) => ({ ...prev, isHappy: true }));
    setTimeout(() => {
      setPetState((prev) => ({ ...prev, isHappy: false }));
    }, 1000);
  };

  return (
    <div
      className="pet-container"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
      }}
    >
      <div
        className={`pet ${petState.isHappy ? 'happy' : ''}`}
        style={{
          transform: `translateY(${petState.y}px) scaleX(${petState.direction})`,
        }}
      >
        <div className="pet-body">
          <div className="pet-face">
            <div className="pet-eye left-eye" />
            <div className="pet-eye right-eye" />
            <div className="pet-mouth" />
          </div>
        </div>
      </div>
      {petState.isHappy && (
        <div className="pet-heart">❤️</div>
      )}
    </div>
  );
  },
);

Pet.displayName = 'Pet';

export default Pet;

