import { useState, useRef, useEffect } from 'react';
import { askPet, getGitCommits, GitCommit } from './api';
import './ChatWindow.css';

interface Message {
  id: number;
  text: string;
  sender: 'user' | 'Bosse';
  timestamp: Date;
}

interface ChatWindowProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ChatWindow({ isOpen, onClose }: ChatWindowProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  const sendMessage = async () => {
    if (!inputText.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now(),
      text: inputText.trim(),
      sender: 'user',
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    const currentInput = inputText.trim().toLowerCase();
    setInputText('');
    setIsLoading(true);

    try {
      // Check if user is asking about git commits
      const isAskingAboutCommits =
        currentInput.includes('commit') ||
        currentInput.includes('git') ||
        currentInput.includes('what did i') ||
        currentInput.includes('recent changes') ||
        currentInput.includes('what changed');

      let gitCommits: GitCommit[] = [];
      let commitsContext = '';
      let repoPath: string | undefined;

      if (isAskingAboutCommits) {
        // Try to extract repository path from the message
        // Look for patterns like "commits in /path/to/repo" or "commits from ~/projects/app"
        const pathPatterns = [
          /(?:commits?|git).*?(?:in|from|at)\s+([^\s]+(?:\s+[^\s]+)*)/i,
          /(?:commits?|git).*?["']([^"']+)["']/i,
          /["']([^"']+)["'].*?(?:commits?|git)/i,
        ];

        for (const pattern of pathPatterns) {
          const match = userMessage.text.match(pattern);
          if (match && match[1]) {
            repoPath = match[1].trim();
            break;
          }
        }

        // Also check for common path indicators
        if (!repoPath) {
          const words = userMessage.text.split(/\s+/);
          for (let i = 0; i < words.length; i++) {
            const word = words[i];
            // Check if it looks like a path (starts with /, ~, or contains :/ or \\
            if (
              word.startsWith('/') ||
              word.startsWith('~') ||
              word.includes(':/') ||
              word.includes('\\')
            ) {
              repoPath = word;
              break;
            }
          }
        }

        try {
          const commitsResult = await getGitCommits(5, repoPath);
          if (commitsResult.success && commitsResult.commits.length > 0) {
            gitCommits = commitsResult.commits;
            const repoInfo = repoPath ? ` från ${repoPath}` : '';
            commitsContext = `\n\nSenaste git-commits${repoInfo}:\n${gitCommits
              .map(
                (c) =>
                  `- ${c.hash} (${c.date}): ${c.message} av ${c.author}`,
              )
              .join('\n')}\n`;
          } else if (commitsResult.error) {
            commitsContext = `\n\nObs: Kunde inte läsa git-commits${repoPath ? ` från ${repoPath}` : ''} (${commitsResult.error}).`;
          }
        } catch (error) {
          console.error('Error fetching git commits:', error);
        }
      }

      // Build conversation context from recent messages
      const recentMessages = [...messages, userMessage].slice(-6); // Last 6 messages for context
      const conversationHistory = recentMessages
        .map((msg) => {
          const role = msg.sender === 'user' ? 'User' : 'Bosse';
          return `${role}: ${msg.text}`;
        })
        .join('\n');

      // Build a more structured prompt with clear system instructions
      const systemInstructions = `Du är en AI-assistent som hjälper en utvecklare att översätta frustrationer till meddelanden för icke-tekniska kollegor och ger allmän support.

VIKTIGA REGLER:
- Håll svaren korta och realistiska (max 30 ord)
- Behåll kontexten från konversationen
- OM användaren uttryckligen ber: "förklara för mina kollegor att...", "översätt till kollegor", "hur säger jag till teamet..." eller liknande:
    → Då ska du översätta användarens tekniska frustration med enkla och roliga metaforer, roliga bilder och brainrot gen-z-slang (t.ex. skibidi, rizz, 67, goofy ahh, aura, sigma).`
      const prompt = `${systemInstructions}

${conversationHistory.length > 0 ? `Senaste konversationen:\n${conversationHistory}\n\n` : ''}${commitsContext}Användarens senaste meddelande: "${userMessage.text}"

Svara nu som Bosse:`;

      // Debug: log the prompt to see what's being sent
      console.log('Sending prompt to AI:', prompt);

      const response = await askPet(prompt);

      const petMessage: Message = {
        id: Date.now() + 1,
        text: response.trim(),
        sender: 'Bosse',
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, petMessage]);
    } catch (error) {
      console.error('Failed to get pet response:', error);
      const errorMessage: Message = {
        id: Date.now() + 1,
        text: 'Förlåt, jag har problem med att svara just nu. Försök igen senare!',
        sender: 'Bosse',
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="chat-window-overlay" onClick={onClose}>
      <div
        className="chat-window"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Chatta med husdjur"
      >
        <div className="chat-window-header">
          <h3>Chatta med Bosse</h3>
          <button
            className="chat-window-close"
            onClick={onClose}
            type="button"
            aria-label="Stäng chatt"
          >
            ×
          </button>
        </div>
        <div className="chat-messages">
          {messages.length === 0 && (
            <div className="chat-empty-state">
              <p>Starta en konversation med Bosse!</p>
              <p style={{ fontSize: '12px', marginTop: '8px', opacity: 0.7 }}>
                Tips: Fråga om commits från vilket repo som helst, t.ex. "commits i
                /sökväg/till/repo" eller "git commits från ~/projekt/mittapp"
              </p>
            </div>
          )}
          {messages.map((message) => (
            <div
              key={message.id}
              className={`chat-message chat-message-${message.sender}`}
            >
              <div className="chat-message-content">{message.text}</div>
            </div>
          ))}
          {isLoading && (
            <div className="chat-message chat-message-pet">
              <div className="chat-message-content chat-loading">
                <span className="typing-indicator">
                  <span></span>
                  <span></span>
                  <span></span>
                </span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
        <div className="chat-input-container">
          <input
            ref={inputRef}
            type="text"
            className="chat-input"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Skriv ett meddelande..."
            disabled={isLoading}
          />
          <button
            className="chat-send-button"
            onClick={sendMessage}
            disabled={!inputText.trim() || isLoading}
            type="button"
            aria-label="Skicka meddelande"
          >
            Skicka
          </button>
        </div>
      </div>
    </div>
  );
}

