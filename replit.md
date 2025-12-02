# VAPI Custom Call Interface

## Overview
A custom mobile-style voice call interface for customer support and lead generation. Uses VAPI as the hidden voice engine while presenting a beautiful custom UI that mimics native phone call screens.

## Project Purpose
- Customer support hotline interface
- Lead generation and deal assistance
- 24/7 AI voice assistance

## Architecture

### Frontend (React + TypeScript)
- **Home Page** (`client/src/pages/home.tsx`): Main call interface with all states
- **Components** (`client/src/components/call-screen/`):
  - `avatar.tsx`: Animated avatar with status indicators
  - `waveform.tsx`: Audio visualization during calls
  - `timer.tsx`: Call duration timer
  - `call-button.tsx`: Start/end call and mute buttons
  - `status-text.tsx`: Dynamic status text display
- **Hooks** (`client/src/hooks/`):
  - `use-vapi.ts`: VAPI SDK integration with call state management + audio recording

### Backend (Express)
- **Routes** (`server/routes.ts`): Call logging and email notification endpoints
- **Storage** (`server/storage.ts`): In-memory storage for call logs

### Shared
- **Schema** (`shared/schema.ts`): TypeScript types for users and call logs

## Tech Stack
- React 18 with TypeScript
- Tailwind CSS for styling
- Framer Motion for animations
- VAPI Web SDK for voice calls
- Express.js backend
- TanStack Query for data fetching
- Resend API for email notifications
- MediaRecorder API for audio recording

## Key Features
1. **Custom Call Screen**: Mobile-style interface with familiar phone UI patterns
2. **VAPI Integration**: Hidden widget with programmatic control
3. **Call States**: Idle, connecting, connected, ended states with smooth transitions
4. **Visual Feedback**: Animated waveform, pulsing rings, call timer
5. **Call Logging**: Automatic logging of call duration and status
6. **Dark Theme**: Professional dark UI optimized for the call experience
7. **Audio Recording & Email Notification**: Records user's voice during calls and sends email with recording when call ends

## Audio Recording & Email Feature
When a call starts:
- Browser's MediaRecorder API captures the user's microphone audio (independent from VAPI)
- Recording is stored in memory as audio chunks

When a call ends:
- Recording is compiled into a single audio file (webm/ogg format)
- Email is sent via Resend API containing:
  - Audio recording as attachment
  - Call start time
  - Call end time
  - Call duration
  - Browser/device info
- No permanent storage - audio is sent and discarded

### Configuration
- **RESEND_API_KEY**: Set in environment secrets for email functionality
- **Email Recipient**: Configured to send to `glowseoulaura@yahoo.com`
  - To change recipient, update the `to` field in `server/routes.ts` line ~80
  - For production, use a verified domain with Resend

## VAPI Configuration
- Public Key: `57327ef9-b2ad-42c5-8ba7-4ec740c07d6f`
- Assistant ID: `c1623607-1749-43bd-9d0d-07221f3dc66c`

## API Endpoints
- `POST /api/calls`: Create a call log
- `GET /api/calls`: Get all call logs
- `GET /api/calls/:id`: Get specific call log
- `GET /api/stats`: Get call statistics
- `POST /api/send-email`: Send email with audio recording attachment (multipart/form-data)

## Development
The app runs on port 5000 with hot reload enabled.
