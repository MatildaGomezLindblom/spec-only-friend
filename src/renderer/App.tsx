import { useRef, useEffect, useState, useCallback } from 'react';
import Pet, { PetRef } from './Pet';
import ChatWindow from './ChatWindow';
import ChatIcon from './ChatIcon';
import SpeechBubble from './SpeechBubble';
import { askPet } from './api';
import './App.css';

export default function App() {
  const petRef = useRef<PetRef>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [speechState, setSpeechState] = useState({ text: '', visible: false });

  const generatePetMessage = useCallback(async () => {
    if (isGenerating || !petRef.current) return;

    setIsGenerating(true);
    try {
      // Create varied prompts for more interesting messages
      const prompts = [
        'Skriv ett kort, uppmuntrande meddelande (max 20 ord) till en ensam utvecklare.',
        'Skapa ett kort, lekfullt meddelande (max 20 ord) som en digital kompis skulle säga.',
        'Generera ett koncist, positivt meddelande (max 20 ord) från en vänlig skrivbordsassistent.',
      ];

      const randomPrompt =
        prompts[Math.floor(Math.random() * prompts.length)];
      const message = await askPet(randomPrompt);

      // Clean up the message (remove quotes, trim, limit length)
      let cleanMessage = message.trim();
      if (cleanMessage.startsWith('"') && cleanMessage.endsWith('"')) {
        cleanMessage = cleanMessage.slice(1, -1);
      }
      if (cleanMessage.length > 300) {
        cleanMessage = cleanMessage.substring(0, 97) + '...';
      }

      petRef.current.setSpeech(cleanMessage);
    } catch (error) {
      console.error('Failed to generate pet message:', error);
      // Fallback to simple messages if API fails
      const fallbackMessages = [
        'Hello!',
        'How are you?',
        'Nice to see you!',
        'Have a great day!',
      ];
      const fallback =
        fallbackMessages[
          Math.floor(Math.random() * fallbackMessages.length)
        ];
      if (petRef.current) {
        petRef.current.setSpeech(fallback);
      }
    } finally {
      setIsGenerating(false);
    }
  }, [isGenerating]);

  // Sync speech bubble state from pet
  useEffect(() => {
    const interval = setInterval(() => {
      if (petRef.current) {
        const state = petRef.current.getSpeechState();
        setSpeechState(state);
      }
    }, 100);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    // Listen for IPC messages to set speech bubble text
    const removeListener = window.electron.ipcRenderer.on(
      'pet-speech',
      (_event, ...args: unknown[]) => {
        const text = typeof args[0] === 'string' ? args[0] : '';
        petRef.current?.setSpeech(text);
      },
    );

    const removeClearListener = window.electron.ipcRenderer.on(
      'pet-clear-speech',
      () => {
        petRef.current?.clearSpeech();
      },
    );

    return () => {
      removeListener();
      removeClearListener();
    };
  }, []);

  useEffect(() => {
    // Wait a bit for the ref to be ready, then generate first message
    const initialTimeout = setTimeout(() => {
      generatePetMessage();
    }, 50000);


    return () => {
      clearTimeout(initialTimeout);
    };
  }, [generatePetMessage]);

  return (
    <>
      <div className="app-container">
        
          {speechState.visible && (
            <SpeechBubble
              text={speechState.text}
              visible={speechState.visible}
              onClose={() => petRef.current?.clearSpeech()}
            />
          )}
          <div className="pet-wrapper">
          <Pet ref={petRef} />
          <ChatIcon onClick={() => setIsChatOpen(true)} />
        </div>
      </div>
      <ChatWindow isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />
    </>
  );
}
