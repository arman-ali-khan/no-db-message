import React, { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Send, Users, MessageCircle, Plus, LogIn, User, Edit3, Trash2, Reply, Check, X, MoreVertical, UserX, History, Clock, Info, Share2, Crown, UserMinus, Copy, CheckCircle, Image, Paperclip } from 'lucide-react';
import { ImageZoom } from './components/ImageZoom';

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
  type?: 'text' | 'image';
  imageUrl?: string;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
}

interface User {
  username: string;
  isTyping: boolean;
}

interface RoomUser {
  id: string;
  username: string;
  joinedAt: string;
  isAdmin: boolean;
}

interface StoredRoom {
  id: string;
  name: string;
  createdAt: string;
  type: 'created' | 'joined';
  adminId?: string;
}

function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [currentView, setCurrentView] = useState<'home' | 'chat' | 'rooms'>('home');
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
  const [storedRooms, setStoredRooms] = useState<StoredRoom[]>([]);
  const [showRoomInfo, setShowRoomInfo] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<{ url: string; fileName?: string } | null>(null);
  const [roomUsers, setRoomUsers] = useState<RoomUser[]>([]);
  const [shareMessage, setShareMessage] = useState('');
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [storedAdmins, setStoredAdmins] = useState<Map<string, string>>(new Map());
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout>();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load data from localStorage on component mount
  useEffect(() => {
    const savedUsername = localStorage.getItem('chatapp-username');
    const savedRooms = localStorage.getItem('chatapp-rooms');
    const savedAdmins = localStorage.getItem('chatapp-admins');
    
    if (savedUsername) {
      setUsername(savedUsername);
    }
    
    if (savedRooms) {
      try {
        setStoredRooms(JSON.parse(savedRooms));
      } catch (error) {
        console.error('Error parsing stored rooms:', error);
      }
    }
    
    if (savedAdmins) {
      try {
        const adminsArray = JSON.parse(savedAdmins);
        setStoredAdmins(new Map(adminsArray));
      } catch (error) {
        console.error('Error parsing stored admins:', error);
      }
    }
  }, []);

  // Save username to localStorage whenever it changes
  useEffect(() => {
    if (username.trim()) {
      localStorage.setItem('chatapp-username', username);
    }
  }, [username]);

  // Save rooms to localStorage whenever storedRooms changes
  useEffect(() => {
    localStorage.setItem('chatapp-rooms', JSON.stringify(storedRooms));
  }, [storedRooms]);

  // Save admins to localStorage whenever storedAdmins changes
  useEffect(() => {
    localStorage.setItem('chatapp-admins', JSON.stringify(Array.from(storedAdmins.entries())));
  }, [storedAdmins]);

  const updateAdminInStorage = (roomId: string, adminId: string) => {
    setStoredAdmins(prev => new Map(prev.set(roomId, adminId)));
    setStoredRooms(prev => prev.map(room => 
      room.id === roomId ? { ...room, adminId } : room
    ));
  };

  const addRoomToStorage = (room: { id: string; name: string; type: 'created' | 'joined' }) => {
    setStoredRooms(prev => {
      // Remove existing room with same ID to avoid duplicates
      const filtered = prev.filter(r => r.id !== room.id);
      return [...filtered, {
        ...room,
        createdAt: new Date().toISOString(),
        adminId: room.type === 'created' ? socket?.id : storedAdmins.get(room.id)
      }];
    });
  };

  const removeRoomFromStorage = (roomId: string) => {
    setStoredRooms(prev => prev.filter(r => r.id !== roomId));
  };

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
      updateAdminInStorage(data.roomId, newSocket.id);
      addRoomToStorage({
        id: data.roomId,
        name: data.roomName,
        type: 'created'
      });
      setError('');
    });

    newSocket.on('join-success', (data) => {
      setCurrentView('chat');
      setRoomId(data.roomId);
      setRoomName(data.roomName);
      setMessages(data.messages);
      setUserCount(data.userCount);
      setIsAdmin(data.isAdmin);
      setRoomUsers(data.userList || []);
      updateAdminInStorage(data.roomId, data.userList?.find(u => u.isAdmin)?.id || '');
      addRoomToStorage({
        id: data.roomId,
        name: data.roomName,
        type: 'joined'
      });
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
      setRoomUsers(data.userList || []);
    });

    newSocket.on('user-left', (data) => {
      setUserCount(data.userCount);
      setRoomUsers(data.userList || []);
    });

    newSocket.on('user-kicked', (data) => {
      setUserCount(data.userCount);
      setRoomUsers(data.userList || []);
    });

    newSocket.on('kicked-from-room', (data) => {
      alert(`You were kicked from "${data.roomName}" by ${data.kickedBy}`);
      leaveRoom();
    });

    newSocket.on('admin-changed', (data) => {
      setIsAdmin(data.newAdminId === socket?.id);
      updateAdminInStorage(roomId, data.newAdminId);
      setRoomUsers(prev => prev.map(user => ({
        ...user,
        isAdmin: user.id === data.newAdminId
      })));
    });

    newSocket.on('room-info', (data) => {
      setUserCount(data.userCount);
      setIsAdmin(data.isAdmin);
      setRoomUsers(data.userList || []);
      const currentAdmin = data.userList?.find(u => u.isAdmin);
      if (currentAdmin) {
        updateAdminInStorage(data.roomId, currentAdmin.id);
      }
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

  const joinRoom = (targetRoomId?: string, targetUsername?: string) => {
    const roomToJoin = targetRoomId || roomId.trim();
    const usernameToUse = targetUsername || username.trim();
    
    if (!socket || !roomToJoin || !usernameToUse) return;
    socket.emit('join-room', { roomId: roomToJoin, username: usernameToUse });
  };

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || (!messageInput.trim() && !selectedImage)) return;

    const messageData: any = { 
      message: messageInput.trim() || (selectedImage ? `Shared an image: ${selectedImage.name}` : ''),
      type: selectedImage ? 'image' : 'text'
    };
    
    if (replyingTo) {
      messageData.replyTo = replyingTo.id;
    }

    if (selectedImage) {
      setIsUploading(true);
      
      // Convert image to blob URL for local preview and base64 for transmission
      const reader = new FileReader();
      reader.onload = (e) => {
        const base64Data = e.target?.result as string;
        messageData.imageUrl = base64Data;
        messageData.fileName = selectedImage.name;
        messageData.fileSize = selectedImage.size;
        messageData.fileType = selectedImage.type;
        
        socket.emit('send-message', messageData);
        setIsUploading(false);
        clearImageSelection();
      };
      reader.onerror = () => {
        console.error('Error reading file');
        setIsUploading(false);
        alert('Error reading image file. Please try again.');
      };
      reader.readAsDataURL(selectedImage);
    } else {
      socket.emit('send-message', messageData);
    }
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

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      // Check file size (limit to 5MB)
      if (file.size > 5 * 1024 * 1024) {
        alert('Image size must be less than 5MB');
        return;
      }
      
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        setImagePreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    } else {
      alert('Please select a valid image file');
    }
  };

  const clearImageSelection = () => {
    setSelectedImage(null);
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const triggerImageSelect = () => {
    fileInputRef.current?.click();
  };

  const leaveRoom = () => {
    setCurrentView('home');
    setMessages([]);
    setRoomId('');
    setRoomName('');
    setUserCount(0);
    setTypingUsers(new Set());
    setShowRoomInfo(false);
    setIsAdmin(false);
    setRoomUsers([]);
    clearImageSelection();
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (timestamp: string) => {
    return new Date(timestamp).toLocaleDateString([], { 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const clearUsername = () => {
    setUsername('');
    localStorage.removeItem('chatapp-username');
  };

  const clearAllRooms = () => {
    setStoredRooms([]);
    setStoredAdmins(new Map());
    localStorage.removeItem('chatapp-rooms');
    localStorage.removeItem('chatapp-admins');
  };

  const getRoomInfo = () => {
    if (!socket) return;
    socket.emit('get-room-info');
  };

  const kickUser = (userId: string) => {
    if (!socket || !isAdmin) return;
    socket.emit('kick-user', { userId });
  };

  const copyRoomId = () => {
    navigator.clipboard.writeText(roomId);
    setShareMessage('Room ID copied to clipboard!');
    setTimeout(() => setShareMessage(''), 3000);
  };

  const shareRoom = () => {
    setShowShareDialog(true);
  };
  // Rooms management view
  const handleNativeShare = async () => {
    const shareText = `Join my chat room!\nRoom ID: ${roomId}\nRoom Name: ${roomName}`;
    try {
      await navigator.share({
        title: `Join ${roomName}`,
        text: shareText,
        url: window.location.href
      });
      setShowShareDialog(false);
    } catch (error) {
      // If native share fails, fall back to clipboard
      navigator.clipboard.writeText(shareText);
      setShareMessage('Room details copied to clipboard!');
      setTimeout(() => setShareMessage(''), 3000);
      setShowShareDialog(false);
    }
  };

  const handleCopyShare = () => {
    const shareText = `Join my chat room!\nRoom ID: ${roomId}\nRoom Name: ${roomName}`;
    navigator.clipboard.writeText(shareText);
    setShareMessage('Room details copied to clipboard!');
    setTimeout(() => setShareMessage(''), 3000);
    setShowShareDialog(false);
  };

  if (currentView === 'rooms') {
    const createdRooms = storedRooms.filter(room => room.type === 'created');
    const joinedRooms = storedRooms.filter(room => room.type === 'joined');

    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-2xl">
          <div className="text-center mb-8">
            <History className="w-16 h-16 text-purple-600 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-gray-800 mb-2">My Rooms</h1>
            <p className="text-gray-600">Manage your created and joined rooms</p>
          </div>

          <div className="space-y-6">
            {/* Created Rooms */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-700 flex items-center">
                  <Plus className="w-5 h-5 mr-2 text-green-600" />
                  Created Rooms ({createdRooms.length})
                </h2>
                {createdRooms.length > 0 && (
                  <button
                    onClick={() => setStoredRooms(prev => prev.filter(r => r.type !== 'created'))}
                    className="text-sm text-red-600 hover:text-red-700"
                  >
                    Clear all
                  </button>
                )}
              </div>
              
              {createdRooms.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <MessageCircle className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No rooms created yet</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {createdRooms.map((room) => (
                    <div key={room.id} className="flex items-center justify-between p-4 bg-green-50 border border-green-200 rounded-lg">
                      <div className="flex-1">
                        <h3 className="font-medium text-gray-800">{room.name}</h3>
                        <p className="text-sm text-gray-600 font-mono">ID: {room.id}</p>
                        {room.adminId && (
                          <p className="text-xs text-green-600 flex items-center">
                            <Crown className="w-3 h-3 mr-1" />
                            Admin room
                          </p>
                        )}
                        <p className="text-xs text-gray-500">Created {formatDate(room.createdAt)}</p>
                      </div>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => joinRoom(room.id, username)}
                          disabled={!connected || !username.trim()}
                          className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                        >
                          Join
                        </button>
                        <button
                          onClick={() => removeRoomFromStorage(room.id)}
                          className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-lg text-sm"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Joined Rooms */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-700 flex items-center">
                  <LogIn className="w-5 h-5 mr-2 text-blue-600" />
                  Joined Rooms ({joinedRooms.length})
                </h2>
                {joinedRooms.length > 0 && (
                  <button
                    onClick={() => setStoredRooms(prev => prev.filter(r => r.type !== 'joined'))}
                    className="text-sm text-red-600 hover:text-red-700"
                  >
                    Clear all
                  </button>
                )}
              </div>
              
              {joinedRooms.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Users className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No rooms joined yet</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {joinedRooms.map((room) => (
                    <div key={room.id} className="flex items-center justify-between p-4 bg-blue-50 border border-blue-200 rounded-lg">
                      <div className="flex-1">
                        <h3 className="font-medium text-gray-800">{room.name}</h3>
                        <p className="text-sm text-gray-600 font-mono">ID: {room.id}</p>
                        {room.adminId && storedAdmins.get(room.id) === socket?.id && (
                          <p className="text-xs text-green-600 flex items-center">
                            <Crown className="w-3 h-3 mr-1" />
                            You're admin
                          </p>
                        )}
                        <p className="text-xs text-gray-500">Joined {formatDate(room.createdAt)}</p>
                      </div>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => joinRoom(room.id, username)}
                          disabled={!connected || !username.trim()}
                          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                        >
                          Rejoin
                        </button>
                        <button
                          onClick={() => removeRoomFromStorage(room.id)}
                          className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-lg text-sm"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-center space-x-4 mt-8">
            <button
              onClick={() => setCurrentView('home')}
              className="px-6 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors duration-200"
            >
              Back to Home
            </button>
            {storedRooms.length > 0 && (
              <button
                onClick={clearAllRooms}
                className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors duration-200"
              >
                Clear All Rooms
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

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

          {/* Username Section */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-gray-700 flex items-center">
                <User className="w-5 h-5 mr-2" />
                Username
              </h2>
              {username && (
                <button
                  onClick={clearUsername}
                  className="text-sm text-red-600 hover:text-red-700"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              type="text"
              placeholder="Enter your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
            />
          </div>

          {/* My Rooms Button */}
          {storedRooms.length > 0 && (
            <div className="mb-6">
              <button
                onClick={() => setCurrentView('rooms')}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white py-3 rounded-lg hover:from-purple-700 hover:to-pink-700 transition-all duration-200 flex items-center justify-center space-x-2"
              >
                <History className="w-5 h-5" />
                <span>My Rooms ({storedRooms.length})</span>
              </button>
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
                placeholder="Room ID"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-200"
              />
              <button
                onClick={() => joinRoom()}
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
             onClick={() => {
               setShowRoomInfo(true);
               getRoomInfo();
             }}
             className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors duration-200 text-sm font-medium flex items-center space-x-2"
           >
             <Info className="w-4 h-4" />
             <span>Room Info</span>
           </button>
            <button
              onClick={leaveRoom}
              className="px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors duration-200 text-sm font-medium"
            >
              Leave Room
            </button>
          </div>
        </div>
      </div>

      {/* Room Info Drawer */}
      {showRoomInfo && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[80vh] overflow-hidden">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Info className="w-6 h-6" />
                  <div>
                    <h2 className="text-xl font-bold">{roomName}</h2>
                    <p className="text-blue-100 text-sm font-mono">ID: {roomId}</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowRoomInfo(false)}
                  className="text-white hover:bg-white/20 rounded-lg p-2 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Share Section */}
            <div className="p-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-3 flex items-center">
                <Share2 className="w-5 h-5 mr-2 text-blue-600" />
                Share Room
              </h3>
              <div className="flex space-x-2">
                <button
                  onClick={copyRoomId}
                  className="flex-1 bg-blue-100 text-blue-700 px-4 py-2 rounded-lg hover:bg-blue-200 transition-colors text-sm font-medium flex items-center justify-center space-x-2"
                >
                  <Copy className="w-4 h-4" />
                  <span>Copy ID</span>
                </button>
                <button
                  onClick={shareRoom}
                  className="flex-1 bg-purple-100 text-purple-700 px-4 py-2 rounded-lg hover:bg-purple-200 transition-colors text-sm font-medium flex items-center justify-center space-x-2"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
              </div>
              {shareMessage && (
                <div className="mt-2 p-2 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm flex items-center">
                  <CheckCircle className="w-4 h-4 mr-2" />
                  {shareMessage}
                </div>
              )}
            </div>

            {/* Users Section */}
            <div className="p-4 overflow-y-auto max-h-64">
              <h3 className="text-lg font-semibold text-gray-800 mb-3 flex items-center">
                <Users className="w-5 h-5 mr-2 text-green-600" />
                Users ({userCount})
              </h3>
              <div className="space-y-2">
                {roomUsers.map((user) => (
                  <div
                    key={user.id}
                    className={`flex items-center justify-between p-3 rounded-lg border ${
                      user.id === socket?.id ? 'bg-blue-50 border-blue-200' : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="relative">
                        <User className="w-8 h-8 text-gray-600" />
                        {user.isAdmin && (
                          <Crown className="w-4 h-4 text-yellow-500 absolute -top-1 -right-1" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-gray-800 flex items-center">
                          {user.username}
                          {user.id === socket?.id && (
                            <span className="ml-2 text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">
                              You
                            </span>
                          )}
                          {user.isAdmin && (
                            <span className="ml-2 text-xs bg-yellow-100 text-yellow-700 px-2 py-1 rounded-full flex items-center">
                              <Crown className="w-3 h-3 mr-1" />
                              Admin
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-gray-500">
                          Joined {formatDate(user.joinedAt)}
                        </p>
                      </div>
                    </div>
                    {isAdmin && user.id !== socket?.id && (
                      <button
                        onClick={() => kickUser(user.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Kick user"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {isAdmin && (
                <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <div className="flex items-center text-yellow-700 text-sm">
                    <Crown className="w-4 h-4 mr-2" />
                    <span className="font-medium">Admin privileges:</span>
                  </div>
                  <p className="text-yellow-600 text-xs mt-1">
                    You can remove users from this room
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share Dialog */}
      {showShareDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
            <div className="p-6">
              <div className="text-center mb-6">
                <Share2 className="w-12 h-12 text-blue-600 mx-auto mb-3" />
                <h3 className="text-xl font-bold text-gray-800 mb-2">Share Room</h3>
                <p className="text-gray-600 text-sm">Choose how to share this room</p>
              </div>

              <div className="space-y-3">
                {navigator.share && (
                  <button
                    onClick={handleNativeShare}
                    className="w-full bg-gradient-to-r from-blue-600 to-purple-600 text-white py-3 px-4 rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all duration-200 flex items-center justify-center space-x-2"
                  >
                    <Share2 className="w-5 h-5" />
                    <span>Share via System</span>
                  </button>
                )}
                
                <button
                  onClick={handleCopyShare}
                  className="w-full bg-gray-100 text-gray-700 py-3 px-4 rounded-lg hover:bg-gray-200 transition-all duration-200 flex items-center justify-center space-x-2"
                >
                  <Copy className="w-5 h-5" />
                  <span>Copy to Clipboard</span>
                </button>

                <div className="bg-gray-50 rounded-lg p-4 text-center">
                  <p className="text-sm text-gray-600 mb-2">Room Details:</p>
                  <p className="font-semibold text-gray-800">{roomName}</p>
                  <p className="font-mono text-sm text-gray-600">ID: {roomId}</p>
                </div>
              </div>

              <div className="flex justify-center mt-6">
                <button
                  onClick={() => setShowShareDialog(false)}
                  className="px-6 py-2 text-gray-600 hover:text-gray-800 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom Modal */}
      {zoomedImage && (
        <ImageZoom
          imageUrl={zoomedImage.url}
          fileName={zoomedImage.fileName}
          onClose={() => setZoomedImage(null)}
        />
      )}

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
                    {message.type === 'image' && message.imageUrl ? (
                      <div className="space-y-2">
                        <img 
                          src={message.imageUrl} 
                          alt={message.fileName || 'Shared image'}
                          className="max-w-full h-auto rounded-lg cursor-pointer hover:opacity-90 transition-opacity shadow-sm"
                          style={{ maxHeight: '300px', maxWidth: '250px' }}
                          onClick={() => setZoomedImage({ url: message.imageUrl!, fileName: message.fileName })}
                          onError={(e) => {
                            console.error('Error loading image:', e);
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                        {message.fileName && (
                          <div className="text-xs opacity-75">
                            <p>{message.fileName}</p>
                            {message.fileSize && (
                              <p className="text-xs opacity-60">
                                {(message.fileSize / 1024 / 1024).toFixed(2)} MB
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm leading-relaxed">{message.content}</p>
                    )}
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
                    {message.userId === socket?.id && message.type !== 'image' && (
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
          {/* Image Preview */}
          {imagePreview && (
            <div className="mb-3 p-3 bg-gray-50 rounded-lg border">
              <div className="flex items-start justify-between">
                <div className="flex items-start space-x-3">
                  <img 
                    src={imagePreview} 
                    alt="Preview" 
                    className="w-16 h-16 object-cover rounded-lg"
                  />
                  <div>
                    <p className="text-sm font-medium text-gray-700">
                      {selectedImage?.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {selectedImage && (selectedImage.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </div>
                </div>
                <button
                  onClick={clearImageSelection}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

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
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={triggerImageSelect}
              className="p-3 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-all duration-200"
              title="Attach image"
            >
              <Image className="w-5 h-5" />
            </button>
            <input
              type="text"
              value={messageInput}
              onChange={(e) => handleTyping(e.target.value)}
              placeholder={
                selectedImage 
                  ? "Add a caption (optional)..." 
                  : replyingTo 
                    ? `Reply to ${replyingTo.username}...` 
                    : "Type your message..."
              }
              className="flex-1 px-4 py-3 border border-gray-300 rounded-full focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
            />
            <button
              type="submit"
              disabled={!messageInput.trim() && !selectedImage || isUploading}
              className="p-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-full hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 relative"
            >
              {isUploading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default App;