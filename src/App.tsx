import React, { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Send, Users, MessageCircle, Plus, LogIn, User, Edit3, Trash2, Reply, Check, X, MoreVertical, UserX } from 'lucide-react';

interface Message {
  id: string;
  userId: string;
  username: string;
  content: string;
  timestamp: string;
  roomId: string;
  edited?: boolean;
  editedAt?: string;
  replyTo?: string;
}

interface User {
  username: string;
  isTyping: boolean;
}

function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [currentView, setCurrentView] = useState<'home' | 'chat'>('home');
  const [username, setUsername] = useState('');
  const [roomId, setRoomId] = useState('');
  const [roomName, setRoomName] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [userCount, setUserCount] = useState(0);
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [showDeleteMenu, setShowDeleteMenu] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    const newSocket = io('http://localhost:3001');
    setSocket(newSocket);

    newSocket.on('connect', () => {
      setConnected(true);
      console.log('Connected to server');
    });

    newSocket.on('disconnect', () => {
      setConnected(false);
      console.log('Disconnected from server');
    });

    newSocket.on('room-created', (data) => {
      setRoomId(data.roomId);
      setError('');
    });

    newSocket.on('join-success', (data) => {
      setCurrentView('chat');
      setRoomId(data.roomId);
      setRoomName(data.roomName);
      setMessages(data.messages);
      setUserCount(data.userCount);
      setError('');
    });

    newSocket.on('join-error', (data) => {
      setError(data.message);
    });

    newSocket.on('new-message', (message) => {
      setMessages(prev => [...prev, message]);
    });

    newSocket.on('message-edited', (data) => {
      setMessages(prev => prev.map(msg => 
        msg.id === data.messageId 
          ? { ...msg, content: data.newContent, edited: data.edited, editedAt: data.editedAt }
          : msg
      ));
    });

    newSocket.on('message-unsent', (data) => {
      setMessages(prev => prev.filter(msg => msg.id !== data.messageId));
    });

    newSocket.on('message-hidden', (data) => {
      setMessages(prev => prev.filter(msg => msg.id !== data.messageId));
    });

    newSocket.on('user-joined', (data) => {
      setUserCount(data.userCount);
    });

    newSocket.on('user-left', (data) => {
      setUserCount(data.userCount);
    });

    newSocket.on('user-typing', (data) => {
      if (data.isTyping) {
        setTypingUsers(prev => new Set([...prev, data.username]));
      } else {
        setTypingUsers(prev => {
          const newSet = new Set(prev);
          newSet.delete(data.username);
          return newSet;
        });
      }
    });

    return () => newSocket.close();
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showDeleteMenu && !(event.target as Element).closest('.relative')) {
        setShowDeleteMenu(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showDeleteMenu]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const createRoom = () => {
    if (!socket || !newRoomName.trim()) return;
    socket.emit('create-room', { roomName: newRoomName.trim() });
  };

  const joinRoom = () => {
    if (!socket || !roomId.trim() || !username.trim()) return;
    socket.emit('join-room', { roomId: roomId.trim(), username: username.trim() });
  };

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !messageInput.trim()) return;

    const messageData: any = { message: messageInput.trim() };
    if (replyingTo) {
      messageData.replyTo = replyingTo.id;
    }

    socket.emit('send-message', messageData);
    setMessageInput('');
    setReplyingTo(null);
    
    // Stop typing indicator
    socket.emit('typing', { isTyping: false });
  };

  const startEdit = (message: Message) => {
    setEditingMessageId(message.id);
    setEditingContent(message.content);
  };

  const cancelEdit = () => {
    setEditingMessageId(null);
    setEditingContent('');
  };

  const saveEdit = () => {
    if (!socket || !editingContent.trim()) return;
    
    socket.emit('edit-message', {
      messageId: editingMessageId,
      newContent: editingContent.trim()
    });
    
    setEditingMessageId(null);
    setEditingContent('');
  };

  const unsendMessage = (messageId: string) => {
    if (!socket) return;
    socket.emit('unsend-message', { messageId });
    setShowDeleteMenu(null);
  };

  const deleteMessageForMe = (messageId: string) => {
    if (!socket) return;
    socket.emit('delete-message-for-me', { messageId });
    setShowDeleteMenu(null);
  };

  const startReply = (message: Message) => {
    setReplyingTo(message);
  };

  const cancelReply = () => {
    setReplyingTo(null);
  };

  const findReplyMessage = (replyId: string) => {
    return messages.find(msg => msg.id === replyId);
  };

  const handleTyping = (value: string) => {
    setMessageInput(value);
    
    if (!socket) return;

    // Send typing indicator
    socket.emit('typing', { isTyping: true });

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Stop typing after 2 seconds of inactivity
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing', { isTyping: false });
    }, 2000);
  };

  const leaveRoom = () => {
    setCurrentView('home');
    setMessages([]);
    setRoomId('');
    setRoomName('');
    setUserCount(0);
    setTypingUsers(new Set());
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (currentView === 'home') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
          <div className="text-center mb-8">
            <MessageCircle className="w-16 h-16 text-blue-600 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-gray-800 mb-2">Chat Rooms</h1>
            <p className="text-gray-600">Create or join a room to start chatting</p>
            <div className="flex items-center justify-center mt-2">
              <div className={`w-3 h-3 rounded-full mr-2 ${connected ? 'bg-green-500' : 'bg-red-500'}`}></div>
              <span className="text-sm text-gray-500">
                {connected ? 'Connected' : 'Connecting...'}
              </span>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-6 text-red-700 text-sm">
              {error}
            </div>
          )}

          {/* Create Room */}
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-gray-700 mb-3 flex items-center">
              <Plus className="w-5 h-5 mr-2" />
              Create New Room
            </h2>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Room name"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
              />
              <button
                onClick={createRoom}
                disabled={!connected || !newRoomName.trim()}
                className="w-full bg-gradient-to-r from-blue-600 to-purple-600 text-white py-3 rounded-lg hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 flex items-center justify-center space-x-2"
              >
                <Plus className="w-5 h-5" />
                <span>Create Room</span>
              </button>
              {roomId && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-center">
                  <p className="text-green-700 text-sm mb-2">Room created successfully!</p>
                  <p className="font-mono text-lg font-bold text-green-800">{roomId}</p>
                  <p className="text-green-600 text-xs mt-1">Share this ID with others</p>
                </div>
              )}
            </div>
          </div>

          {/* Join Room */}
          <div>
            <h2 className="text-lg font-semibold text-gray-700 mb-3 flex items-center">
              <LogIn className="w-5 h-5 mr-2" />
              Join Existing Room
            </h2>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-200"
              />
              <input
                type="text"
                placeholder="Room ID"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-200"
              />
              <button
                onClick={joinRoom}
                disabled={!connected || !roomId.trim() || !username.trim()}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white py-3 rounded-lg hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 flex items-center justify-center space-x-2"
              >
                <LogIn className="w-5 h-5" />
                <span>Join Room</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 p-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <MessageCircle className="w-8 h-8 text-blue-600" />
            <div>
              <h1 className="text-xl font-bold text-gray-800">{roomName}</h1>
              <p className="text-sm text-gray-500 font-mono">ID: {roomId}</p>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center text-gray-600">
              <Users className="w-5 h-5 mr-2" />
              <span className="text-sm font-medium">{userCount} online</span>
            </div>
            <button
              onClick={leaveRoom}
              className="px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors duration-200 text-sm font-medium"
            >
              Leave Room
            </button>
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.userId === socket?.id ? 'justify-end' : 'justify-start'}`}
            >
              <div className={`max-w-xs lg:max-w-md px-4 py-2 rounded-2xl ${
                message.userId === socket?.id
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white ml-4'
                  : 'bg-white text-gray-800 shadow-sm border mr-4'
              } group relative`}>
                {/* Reply indicator */}
                {message.replyTo && (
                  <div className={`text-xs mb-2 p-2 rounded-lg ${
                    message.userId === socket?.id 
                      ? 'bg-blue-500/20 text-blue-100' 
                      : 'bg-gray-100 text-gray-600'
                  }`}>
                    <div className="flex items-center mb-1">
                      <Reply className="w-3 h-3 mr-1" />
                      <span className="font-medium">
                        {findReplyMessage(message.replyTo)?.username || 'Unknown'}
                      </span>
                    </div>
                    <p className="truncate">
                      {findReplyMessage(message.replyTo)?.content || 'Message not found'}
                    </p>
                  </div>
                )}

                {message.userId !== socket?.id && (
                  <div className="flex items-center mb-1">
                    <User className="w-3 h-3 mr-1 text-gray-500" />
                    <span className="text-xs font-medium text-gray-600">{message.username}</span>
                  </div>
                )}

                {editingMessageId === message.id ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editingContent}
                      onChange={(e) => setEditingContent(e.target.value)}
                      className="w-full px-2 py-1 text-sm bg-white text-gray-800 border rounded"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveEdit();
                        if (e.key === 'Escape') cancelEdit();
                      }}
                      autoFocus
                    />
                    <div className="flex space-x-2">
                      <button
                        onClick={saveEdit}
                        className="p-1 bg-green-500 text-white rounded hover:bg-green-600"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        onClick={cancelEdit}
                        className="p-1 bg-gray-500 text-white rounded hover:bg-gray-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm leading-relaxed">{message.content}</p>
                    <div className="flex items-center justify-between mt-1">
                      <span className={`text-xs ${
                        message.userId === socket?.id ? 'text-blue-100' : 'text-gray-500'
                      }`}>
                        {formatTime(message.timestamp)}
                        {message.edited && (
                          <span className="ml-1 italic">(edited)</span>
                        )}
                      </span>
                    </div>
                  </>
                )}

                {/* Message actions */}
                {!editingMessageId && (
                  <div className={`absolute top-0 ${
                    message.userId === socket?.id ? 'left-0 -translate-x-full' : 'right-0 translate-x-full'
                  } opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex space-x-1 bg-white rounded-lg shadow-lg p-1 border`}>
                    <button
                      onClick={() => startReply(message)}
                      className="p-1 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded"
                      title="Reply"
                    >
                      <Reply className="w-3 h-3" />
                    </button>
                    {message.userId === socket?.id && (
                      <div className="flex space-x-1">
                        <button
                          onClick={() => startEdit(message)}
                          className="p-1 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded"
                          title="Edit"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <div className="relative">
                          <button
                            onClick={() => setShowDeleteMenu(showDeleteMenu === message.id ? null : message.id)}
                            className="p-1 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Delete Options"
                          >
                            <MoreVertical className="w-3 h-3" />
                          </button>
                          {showDeleteMenu === message.id && (
                            <div className="absolute top-full left-0 mt-1 bg-white border rounded-lg shadow-lg py-1 z-10 min-w-32">
                              <button
                                onClick={() => unsendMessage(message.id)}
                                className="w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center"
                              >
                                <Trash2 className="w-3 h-3 mr-2" />
                                Unsend
                              </button>
                              <button
                                onClick={() => deleteMessageForMe(message.id)}
                                className="w-full px-3 py-2 text-left text-sm text-gray-600 hover:bg-gray-50 flex items-center"
                              >
                                <UserX className="w-3 h-3 mr-2" />
                                Delete for me
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {message.userId !== socket?.id && (
                      <button
                        onClick={() => deleteMessageForMe(message.id)}
                        className="p-1 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded"
                        title="Delete for me"
                      >
                        <UserX className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Typing indicators */}
          {typingUsers.size > 0 && (
            <div className="flex justify-start">
              <div className="bg-gray-100 text-gray-600 px-4 py-2 rounded-2xl mr-4 text-sm">
                <span className="italic">
                  {Array.from(typingUsers).join(', ')} {typingUsers.size === 1 ? 'is' : 'are'} typing...
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Message Input */}
        <div className="p-4 bg-white border-t border-gray-200">
          {/* Reply indicator */}
          {replyingTo && (
            <div className="mb-3 p-3 bg-gray-50 rounded-lg border-l-4 border-blue-500">
              <div className="flex items-center justify-between">
                <div className="flex items-center text-sm text-gray-600">
                  <Reply className="w-4 h-4 mr-2" />
                  <span>Replying to <strong>{replyingTo.username}</strong></span>
                </div>
                <button
                  onClick={cancelReply}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-gray-700 mt-1 truncate">{replyingTo.content}</p>
            </div>
          )}

          <form onSubmit={sendMessage} className="flex items-center space-x-2">
            <input
              type="text"
              value={messageInput}
              onChange={(e) => handleTyping(e.target.value)}
              placeholder={replyingTo ? `Reply to ${replyingTo.username}...` : "Type your message..."}
              className="flex-1 px-4 py-3 border border-gray-300 rounded-full focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
            />
            <button
              type="submit"
              disabled={!messageInput.trim()}
              className="p-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-full hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default App;