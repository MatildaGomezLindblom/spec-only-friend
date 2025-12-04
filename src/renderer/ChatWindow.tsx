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
            const repoInfo = repoPath ? ` from ${repoPath}` : '';
            commitsContext = `\n\nRecent git commits${repoInfo}:\n${gitCommits
              .map(
                (c) =>
                  `- ${c.hash} (${c.date}): ${c.message} by ${c.author}`,
              )
              .join('\n')}\n`;
          } else if (commitsResult.error) {
            commitsContext = `\n\nNote: Could not read git commits${repoPath ? ` from ${repoPath}` : ''} (${commitsResult.error}).`;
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

      const prompt = `You are an honest and feisty and sassy developer companion having a conversation. Keep responses brief and realistic (max 30 words). Maintain context from the conversation.

${conversationHistory.length > 0 ? `Recent conversation:\n${conversationHistory}\n\n` : ''}${commitsContext}Respond to the user's latest message: "${userMessage.text}"`;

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
        text: "Sorry, I'm having trouble responding right now. Try again later!",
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
        aria-label="Chat with pet"
      >
        <div className="chat-window-header">
          <h3>Chat with Bosse</h3>
          <button
            className="chat-window-close"
            onClick={onClose}
            type="button"
            aria-label="Close chat"
          >
            ×
          </button>
        </div>
        <div className="chat-messages">
          {messages.length === 0 && (
            <div className="chat-empty-state">
              <p>Start a conversation with Bosse!</p>
              <p style={{ fontSize: '12px', marginTop: '8px', opacity: 0.7 }}>
                Tip: Ask about commits from any repo, e.g., "commits in
                /path/to/repo" or "git commits from ~/projects/myapp"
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
            placeholder="Type a message..."
            disabled={isLoading}
          />
          <button
            className="chat-send-button"
            onClick={sendMessage}
            disabled={!inputText.trim() || isLoading}
            type="button"
            aria-label="Send message"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

