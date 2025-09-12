# Socket.io Chat Room Application

A real-time chat application built with React, TypeScript, Socket.io, and Tailwind CSS.

## Features

- Real-time messaging with Socket.io
- Create and join chat rooms
- User authentication with persistent usernames
- Message editing and deletion
- Reply to messages
- Image and file sharing
- Typing indicators
- Room administration (kick users)
- Responsive design

## Project Structure

```
├── src/                 # Client application (React + TypeScript)
├── server/             # Server application (Node.js + Socket.io)
└── ...
```

## Local Development

### Client (Frontend)

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file based on `.env.example`

3. Start the development server:
   ```bash
   npm run dev
   ```

### Server (Backend)

1. Navigate to the server directory:
   ```bash
   cd server
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file based on `.env.example`

4. Start the server:
   ```bash
   npm start
   ```

## Deployment

### Client Deployment
The client can be deployed to any static hosting service like Netlify, Vercel, or GitHub Pages.

### Server Deployment (Render)
1. Create a new Web Service on Render
2. Connect your repository
3. Set the following:
   - **Root Directory**: `server`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Add environment variables:
   - `CLIENT_URL`: Your deployed client URL

## Environment Variables

### Client (.env)
- `VITE_SERVER_URL`: Socket.io server URL

### Server (server/.env)
- `PORT`: Server port (default: 3001)
- `CLIENT_URL`: Client application URL for CORS

## Technologies Used

- **Frontend**: React, TypeScript, Tailwind CSS, Socket.io Client
- **Backend**: Node.js, Express, Socket.io
- **Build Tool**: Vite
- **Icons**: Lucide React