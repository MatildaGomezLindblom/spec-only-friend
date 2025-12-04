import { useState, useEffect } from 'react';
import './SpeechBubble.css';

interface SpeechBubbleProps {
  text: string;
  visible?: boolean;
  onClose?: () => void;
}

export default function SpeechBubble({
  text,
  visible = true,
  onClose,
}: SpeechBubbleProps) {
  const [isVisible, setIsVisible] = useState(visible);

  useEffect(() => {
    setIsVisible(visible);
  }, [visible]);

  if (!isVisible || !text) {
    return null;
  }

  return (
    <div className="speech-bubble-container">
      <div className="speech-bubble">
        <div className="speech-bubble-content">
          {text}
        </div>
        {onClose && (
          <button
            className="speech-bubble-close"
            onClick={(e) => {
              e.stopPropagation();
              setIsVisible(false);
              onClose?.();
            }}
            type="button"
            aria-label="Close speech bubble"
          >
            ×
          </button>
        )}
      </div>
      <div className="speech-bubble-tail" />
    </div>
  );
}

