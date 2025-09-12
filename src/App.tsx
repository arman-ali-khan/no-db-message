import React, { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Send, Users, Settings, Image, Reply, Edit3, Trash2, Eye, EyeOff, Crown, UserX } from 'lucide-react';
import { NameDialog } from './components/NameDialog';
import { ImageZoom } from './components/ImageZoom';
import { ConfirmDialog } from './components/ConfirmDialog';
import { InputDialog } from './components/InputDialog';
import { AlertDialog } from './components/AlertDialog';

interface Message {
  id: string;
  userId: string;
  username: string;
  content: string;
  timestamp: string;
  roomId: string;
  edited: boolean;
  editedAt?: string;
  replyTo?: string;
  type?: 'text' | 'image';
  imageUrl?: string;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
}

interface User {
  id: string;
  username: string;
  joinedAt: string;
  isAdmin: boolean;
}

interface RoomInfo {
  roomId: string;
  roomName: string;
  userCount: number;
  isAdmin: boolean;
  userList: User[];
}

function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [username, setUsername] = useState('');
  const [showNameDialog, setShowNameDialog] = useState(true);
  const [roomId, setRoomId] = useState('');
  const [roomName, setRoomName] = useState('');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [userCount, setUserCount] = useState(0);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [showRoomInfo, setShowRoomInfo] = useState(false);
  const [roomInfo, setRoomInfo] = useState<RoomInfo | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [zoomedImage, setZoomedImage] = useState<{ url: string; fileName?: string } | null>(null);
  
  // Dialog states
  const [showCreateRoomDialog, setShowCreateRoomDialog] = useState(false);
  const [showJoinRoomDialog, setShowJoinRoomDialog] = useState(false);
  const [showKickConfirm, setShowKickConfirm] = useState<{ userId: string; username: string } | null>(null);
  const [showUnsendConfirm, setShowUnsendConfirm] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [showAlert, setShowAlert] = useState<{ title: string; message: string; type: 'error' | 'success' | 'info' | 'warning' } | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Load username from localStorage on component mount
  useEffect(() => {
    const savedUsername = localStorage.getItem('chatUsername');
    if (savedUsername) {
      setUsername(savedUsername);
      setShowNameDialog(false);
    }
  }, []);

  const handleNameSubmit = (name: string) => {
    setUsername(name);
    localStorage.setItem('chatUsername', name);
    setShowNameDialog(false);
  };

  useEffect(() => {
    if (!username) return;

    const newSocket = io(import.meta.env.VITE_SERVER_URL || 'http://localhost:3001');
    setSocket(newSocket);

    newSocket.on('connect', () => {
      setIsConnected(true);
    });

    newSocket.on('disconnect', () => {
      setIsConnected(false);
    });

    newSocket.on('room-created', (data) => {
      setRoomId(data.roomId);
      setRoomName(data.roomName);
      newSocket.emit('join-room', { roomId: data.roomId, username });
    });

    newSocket.on('join-success', (data) => {
      setRoomId(data.roomId);
      setRoomName(data.roomName);
      setMessages(data.messages);
      setUserCount(data.userCount);
      setRoomInfo({
        roomId: data.roomId,
        roomName: data.roomName,
        userCount: data.userCount,
        isAdmin: data.isAdmin,
        userList: data.userList
      });
    });

    newSocket.on('join-error', (data) => {
      setShowAlert({
        title: 'Join Error',
        message: data.message,
        type: 'error'
      });
    });

    newSocket.on('new-message', (message: Message) => {
      setMessages(prev => [...prev, message]);
    });

    newSocket.on('user-joined', (data) => {
      setUserCount(data.userCount);
      if (roomInfo) {
        setRoomInfo(prev => prev ? { ...prev, userCount: data.userCount, userList: data.userList } : null);
      }
    });

    newSocket.on('user-left', (data) => {
      setUserCount(data.userCount);
      if (roomInfo) {
        setRoomInfo(prev => prev ? { ...prev, userCount: data.userCount, userList: data.userList } : null);
      }
    });

    newSocket.on('user-typing', (data) => {
      if (data.isTyping) {
        setTypingUsers(prev => [...prev.filter(u => u !== data.username), data.username]);
      } else {
        setTypingUsers(prev => prev.filter(u => u !== data.username));
      }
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

    newSocket.on('room-info', (data) => {
      setRoomInfo(data);
    });

    newSocket.on('kicked-from-room', (data) => {
      setShowAlert({
        title: 'Kicked from Room',
        message: `You were kicked from ${data.roomName} by ${data.kickedBy}`,
        type: 'warning'
      });
      setRoomId('');
      setRoomName('');
      setMessages([]);
      setUserCount(0);
      setRoomInfo(null);
    });

    newSocket.on('user-kicked', (data) => {
      setUserCount(data.userCount);
      if (roomInfo) {
        setRoomInfo(prev => prev ? { ...prev, userCount: data.userCount, userList: data.userList } : null);
      }
    });

    newSocket.on('admin-changed', (data) => {
      if (roomInfo) {
        setRoomInfo(prev => prev ? { 
          ...prev, 
          isAdmin: newSocket.id === data.newAdminId,
          userList: prev.userList.map(user => ({
            ...user,
            isAdmin: user.id === data.newAdminId
          }))
        } : null);
      }
    });

    return () => {
      newSocket.disconnect();
    };
  }, [username]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const createRoom = () => {
    setShowCreateRoomDialog(true);
  };

  const handleCreateRoom = (roomName: string) => {
    if (socket) {
      socket.emit('create-room', { roomName: roomName || 'New Room' });
    }
    setShowCreateRoomDialog(false);
  };

  const joinRoom = () => {
    setShowJoinRoomDialog(true);
  };

  const handleJoinRoom = (roomIdToJoin: string) => {
    if (roomIdToJoin.trim() && socket) {
      socket.emit('join-room', { roomId: roomIdToJoin.trim(), username });
    }
    setShowJoinRoomDialog(false);
  };

  const sendMessage = () => {
    if (message.trim() && socket && roomId) {
      const messageData: any = {
        message: message.trim(),
        replyTo: replyingTo?.id || null
      };

      socket.emit('send-message', messageData);
      setMessage('');
      setReplyingTo(null);
      
      // Stop typing indicator
      if (isTyping) {
        socket.emit('typing', { isTyping: false });
        setIsTyping(false);
      }
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (editingMessage) {
        saveEdit();
      } else {
        sendMessage();
      }
    }
  };

  const handleTyping = (value: string) => {
    setMessage(value);
    
    if (socket && roomId) {
      if (!isTyping && value.trim()) {
        socket.emit('typing', { isTyping: true });
        setIsTyping(true);
      }
      
      // Clear existing timeout
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      
      // Set new timeout
      typingTimeoutRef.current = setTimeout(() => {
        if (isTyping) {
          socket.emit('typing', { isTyping: false });
          setIsTyping(false);
        }
      }, 1000);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !socket || !roomId) return;

    // Check file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      setShowAlert({
        title: 'File Too Large',
        message: 'File size must be less than 10MB',
        type: 'error'
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      
      const messageData = {
        message: file.name,
        type: file.type.startsWith('image/') ? 'image' : 'file',
        imageUrl: file.type.startsWith('image/') ? result : null,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        replyTo: replyingTo?.id || null
      };

      socket.emit('send-message', messageData);
      setReplyingTo(null);
    };
    
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const getRoomInfo = () => {
    if (socket) {
      socket.emit('get-room-info');
      setShowRoomInfo(true);
    }
  };

  const kickUser = (userId: string) => {
    if (roomInfo?.isAdmin) {
      const user = roomInfo.userList.find(u => u.id === userId);
      if (user) {
        setShowKickConfirm({ userId, username: user.username });
      }
    }
  };

  const handleKickUser = () => {
    if (socket && showKickConfirm) {
      socket.emit('kick-user', { userId: showKickConfirm.userId });
    }
    setShowKickConfirm(null);
  };

  const startEdit = (message: Message) => {
    setEditingMessage(message.id);
    setEditContent(message.content);
  };

  const saveEdit = () => {
    if (socket && editingMessage && editContent.trim()) {
      socket.emit('edit-message', {
        messageId: editingMessage,
        newContent: editContent.trim()
      });
      setEditingMessage(null);
      setEditContent('');
    }
  };

  const cancelEdit = () => {
    setEditingMessage(null);
    setEditContent('');
  };

  const unsendMessage = (messageId: string) => {
    setShowUnsendConfirm(messageId);
  };

  const handleUnsendMessage = () => {
    if (socket && showUnsendConfirm) {
      socket.emit('unsend-message', { messageId: showUnsendConfirm });
    }
    setShowUnsendConfirm(null);
  };

  const deleteMessageForMe = (messageId: string) => {
    setShowDeleteConfirm(messageId);
  };

  const handleDeleteMessageForMe = () => {
    if (socket && showDeleteConfirm) {
      socket.emit('delete-message-for-me', { messageId: showDeleteConfirm });
    }
    setShowDeleteConfirm(null);
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const findReplyMessage = (replyId: string) => {
    return messages.find(msg => msg.id === replyId);
  };

  if (showNameDialog) {
    return <NameDialog onNameSubmit={handleNameSubmit} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-4 sm:p-6 lg:p-8 w-full max-w-sm sm:max-w-md lg:max-w-lg xl:max-w-xl">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 mb-2 text-center">
            Chat Room
          </h1>
          <p className="text-sm sm:text-base text-gray-600 text-center">
            Welcome, <span className="font-semibold text-blue-600">{username}</span>!
          </p>
          <div className="flex items-center justify-center mt-2">
            <div className={`w-2 h-2 rounded-full mr-2 ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
            <span className="text-sm text-gray-500">
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>

        {!roomId ? (
          <div className="space-y-4">
            <button
              onClick={createRoom}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-colors text-sm sm:text-base"
            >
              Create Room
            </button>
            <button
              onClick={joinRoom}
              className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-3 px-4 rounded-lg transition-colors text-sm sm:text-base"
            >
              Join Room
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-gray-50 rounded-lg p-3 sm:p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-gray-800 text-sm sm:text-base truncate mr-2">{roomName}</h3>
                <button
                  onClick={getRoomInfo}
                  className="text-gray-500 hover:text-gray-700 transition-colors flex-shrink-0"
                >
                  <Settings className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center text-xs sm:text-sm text-gray-600 flex-wrap">
                <Users className="w-4 h-4 mr-1" />
                <span>{userCount} user{userCount !== 1 ? 's' : ''}</span>
                <span className="mx-1 sm:mx-2">•</span>
                <span className="font-mono text-xs bg-gray-200 px-1 sm:px-2 py-1 rounded break-all">
                  {roomId}
                </span>
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-3 sm:p-4 h-64 sm:h-80 lg:h-96 overflow-y-auto space-y-3">
              {messages.map((msg) => {
                const replyMessage = msg.replyTo ? findReplyMessage(msg.replyTo) : null;
                const isOwnMessage = msg.userId === socket?.id;
                const isOwnPersistentMessage = msg.persistentUserId && socket && users.get(socket.id)?.persistentUserId === msg.persistentUserId;
                const isMyMessage = isOwnMessage || isOwnPersistentMessage;
                
                return (
                  <div key={msg.id} className={`flex ${isMyMessage ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] sm:max-w-xs lg:max-w-md px-3 sm:px-4 py-2 rounded-lg ${
                      isMyMessage 
                        ? 'bg-blue-600 text-white' 
                        : 'bg-white text-gray-800 border'
                    }`}>
                      {replyMessage && (
                        <div className={`text-xs mb-2 p-1 sm:p-2 rounded border-l-2 ${
                          isMyMessage 
                            ? 'bg-blue-500 border-blue-300' 
                            : 'bg-gray-100 border-gray-300'
                        }`}>
                          <div className="font-semibold truncate">{replyMessage.username}</div>
                          <div className="truncate">{replyMessage.content}</div>
                        </div>
                      )}
                      
                      <div className="flex items-start justify-between mb-1 gap-2">
                        <span className={`text-xs font-semibold ${
                          isMyMessage ? 'text-blue-100' : 'text-gray-600'
                        } truncate flex-1`}>
                          {msg.username}
                        </span>
                        <span className={`text-xs whitespace-nowrap ${
                          isMyMessage ? 'text-blue-100' : 'text-gray-500'
                        }`}>
                          {formatTime(msg.timestamp)}
                          {msg.edited && ' (edited)'}
                        </span>
                      </div>
                      
                      {msg.type === 'image' && msg.imageUrl ? (
                        <div className="mb-2">
                          <img 
                            src={msg.imageUrl} 
                            alt={msg.fileName || 'Uploaded image'}
                            className="max-w-full h-auto rounded cursor-pointer hover:opacity-90 transition-opacity"
                            style={{ maxHeight: '150px' }}
                            onClick={() => setZoomedImage({ url: msg.imageUrl!, fileName: msg.fileName })}
                          />
                          {msg.fileName && (
                            <div className={`text-xs mt-1 ${
                              isMyMessage ? 'text-blue-100' : 'text-gray-600'
                            }`}>
                              {msg.fileName}
                              {msg.fileSize && ` (${formatFileSize(msg.fileSize)})`}
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-sm break-words">{msg.content}</p>
                      )}
                      
                      {isMyMessage && (
                        <div className="flex items-center space-x-1 sm:space-x-2 mt-2 flex-wrap">
                          <button
                            onClick={() => setReplyingTo(msg)}
                            className="text-blue-100 hover:text-white transition-colors"
                            title="Reply"
                          >
                            <Reply className="w-3 h-3 sm:w-4 sm:h-4" />
                          </button>
                          <button
                            onClick={() => startEdit(msg)}
                            className="text-blue-100 hover:text-white transition-colors"
                            title="Edit"
                          >
                            <Edit3 className="w-3 h-3 sm:w-4 sm:h-4" />
                          </button>
                          <button
                            onClick={() => unsendMessage(msg.id)}
                            className="text-blue-100 hover:text-white transition-colors"
                            title="Unsend"
                          >
                            <Trash2 className="w-3 h-3 sm:w-4 sm:h-4" />
                          </button>
                          <button
                            onClick={() => deleteMessageForMe(msg.id)}
                            className="text-blue-100 hover:text-white transition-colors"
                            title="Delete for me"
                          >
                            <EyeOff className="w-3 h-3 sm:w-4 sm:h-4" />
                          </button>
                        </div>
                      )}
                      
                      {!isMyMessage && (
                        <div className="flex items-center space-x-1 sm:space-x-2 mt-2">
                          <button
                            onClick={() => setReplyingTo(msg)}
                            className="text-gray-500 hover:text-gray-700 transition-colors"
                            title="Reply"
                          >
                            <Reply className="w-3 h-3 sm:w-4 sm:h-4" />
                          </button>
                          <button
                            onClick={() => deleteMessageForMe(msg.id)}
                            className="text-gray-500 hover:text-gray-700 transition-colors"
                            title="Delete for me"
                          >
                            <EyeOff className="w-3 h-3 sm:w-4 sm:h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              
              {typingUsers.length > 0 && (
                <div className="text-xs sm:text-sm text-gray-500 italic px-2">
                  {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
                </div>
              )}
              
              <div ref={messagesEndRef} />
            </div>

            {replyingTo && (
              <div className="bg-blue-50 border-l-4 border-blue-400 p-2 sm:p-3 rounded">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs sm:text-sm font-semibold text-blue-800">
                      Replying to {replyingTo.username}
                    </div>
                    <div className="text-xs sm:text-sm text-blue-600 truncate">
                      {replyingTo.content}
                    </div>
                  </div>
                  <button
                    onClick={() => setReplyingTo(null)}
                    className="text-blue-400 hover:text-blue-600 transition-colors text-lg sm:text-xl"
                  >
                    ×
                  </button>
                </div>
              </div>
            )}

            {editingMessage ? (
              <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-2">
                <input
                  type="text"
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  onKeyPress={handleKeyPress}
                  className="flex-1 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm sm:text-base"
                  placeholder="Edit message..."
                  autoFocus
                />
                <div className="flex space-x-2">
                  <button
                    onClick={saveEdit}
                    className="bg-green-600 hover:bg-green-700 text-white px-3 sm:px-4 py-2 rounded-lg transition-colors text-sm sm:text-base flex-1 sm:flex-none"
                  >
                    Save
                  </button>
                  <button
                    onClick={cancelEdit}
                    className="bg-gray-600 hover:bg-gray-700 text-white px-3 sm:px-4 py-2 rounded-lg transition-colors text-sm sm:text-base flex-1 sm:flex-none"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={message}
                  onChange={(e) => handleTyping(e.target.value)}
                  onKeyPress={handleKeyPress}
                  className="flex-1 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm sm:text-base"
                  placeholder="Type a message..."
                />
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  className="hidden"
                  accept="image/*,*"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-gray-600 hover:bg-gray-700 text-white px-3 sm:px-4 py-2 rounded-lg transition-colors"
                  title="Upload file"
                >
                  <Image className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
                <button
                  onClick={sendMessage}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-3 sm:px-4 py-2 rounded-lg transition-colors"
                >
                  <Send className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>
            )}
          </div>
        )}

        {showRoomInfo && roomInfo && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl p-4 sm:p-6 max-w-sm sm:max-w-md w-full mx-4 max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base sm:text-lg font-semibold text-gray-800">Room Info</h3>
                <button
                  onClick={() => setShowRoomInfo(false)}
                  className="text-gray-500 hover:text-gray-700 transition-colors"
                >
                  ×
                </button>
              </div>
              
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-gray-600">Room Name</p>
                  <p className="font-semibold text-sm sm:text-base break-words">{roomInfo.roomName}</p>
                </div>
                
                <div>
                  <p className="text-sm text-gray-600">Room ID</p>
                  <p className="font-mono text-xs sm:text-sm bg-gray-100 px-2 py-1 rounded break-all">
                    {roomInfo.roomId}
                  </p>
                </div>
                
                <div>
                  <p className="text-sm text-gray-600 mb-2">
                    Users ({roomInfo.userCount})
                  </p>
                  <div className="space-y-2">
                    {roomInfo.userList.map((user) => (
                      <div key={user.id} className="flex items-center justify-between p-2 bg-gray-50 rounded text-sm">
                        <div className="flex items-center">
                          <span className="font-medium truncate mr-2">{user.username}</span>
                          {user.isAdmin && (
                            <Crown className="w-4 h-4 text-yellow-500 ml-2" title="Admin" />
                          )}
                        </div>
                        <div className="flex items-center space-x-1 sm:space-x-2">
                          <span className="text-xs text-gray-500 hidden sm:inline">
                            {new Date(user.joinedAt).toLocaleTimeString()}
                          </span>
                          {roomInfo.isAdmin && user.id !== socket?.id && (
                            <button
                              onClick={() => kickUser(user.id)}
                              className="text-red-500 hover:text-red-700 transition-colors"
                              title="Kick user"
                            >
                              <UserX className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {zoomedImage && (
          <ImageZoom
            imageUrl={zoomedImage.url}
            fileName={zoomedImage.fileName}
            onClose={() => setZoomedImage(null)}
          />
        )}

        {/* Create Room Dialog */}
        <InputDialog
          isOpen={showCreateRoomDialog}
          title="Create New Room"
          message="Enter a name for your new chat room:"
          placeholder="Room name..."
          confirmText="Create Room"
          onConfirm={handleCreateRoom}
          onCancel={() => setShowCreateRoomDialog(false)}
          validation={(value) => {
            if (!value.trim()) return null; // Allow empty for default name
            if (value.length > 50) return 'Room name must be less than 50 characters';
            return null;
          }}
        />

        {/* Join Room Dialog */}
        <InputDialog
          isOpen={showJoinRoomDialog}
          title="Join Room"
          message="Enter the room ID you want to join:"
          placeholder="Room ID..."
          confirmText="Join Room"
          onConfirm={handleJoinRoom}
          onCancel={() => setShowJoinRoomDialog(false)}
          validation={(value) => {
            if (!value.trim()) return 'Please enter a room ID';
            if (value.length < 3) return 'Room ID must be at least 3 characters';
            return null;
          }}
        />

        {/* Kick User Confirmation */}
        {showKickConfirm && (
          <ConfirmDialog
            isOpen={true}
            title="Kick User"
            message={`Are you sure you want to kick ${showKickConfirm.username} from the room?`}
            type="warning"
            confirmText="Kick User"
            onConfirm={handleKickUser}
            onCancel={() => setShowKickConfirm(null)}
          />
        )}

        {/* Unsend Message Confirmation */}
        {showUnsendConfirm && (
          <ConfirmDialog
            isOpen={true}
            title="Unsend Message"
            message="Are you sure you want to unsend this message? This action cannot be undone and the message will be removed for everyone."
            type="warning"
            confirmText="Unsend"
            onConfirm={handleUnsendMessage}
            onCancel={() => setShowUnsendConfirm(null)}
          />
        )}

        {/* Delete Message Confirmation */}
        {showDeleteConfirm && (
          <ConfirmDialog
            isOpen={true}
            title="Delete Message"
            message="Are you sure you want to delete this message for yourself? The message will only be hidden from your view."
            type="info"
            confirmText="Delete for Me"
            onConfirm={handleDeleteMessageForMe}
            onCancel={() => setShowDeleteConfirm(null)}
          />
        )}

        {/* Alert Dialog */}
        {showAlert && (
          <AlertDialog
            isOpen={true}
            title={showAlert.title}
            message={showAlert.message}
            type={showAlert.type}
            onClose={() => setShowAlert(null)}
          />
        )}
      </div>
    </div>
  );
}

export default App;