import { useCallback, useEffect, useRef, useState } from "react";
import Vapi from "@vapi-ai/web";
import { apiRequest } from "@/lib/queryClient";
import ringtoneAudio from "@assets/ringtone-023-376906_1764668466136.mp3";

export type CallStatus = "idle" | "connecting" | "connected" | "ended" | "failed";

interface UseVapiOptions {
  publicKey: string;
  assistantId: string;
}

interface UseVapiReturn {
  status: CallStatus;
  isMuted: boolean;
  volumeLevel: number;
  callDuration: number;
  startCall: () => Promise<void>;
  endCall: () => void;
  toggleMute: () => void;
  resetStatus: () => void;
}

const RINGTONE_URL = ringtoneAudio;

function getBrowserInfo(): string {
  const ua = navigator.userAgent;
  let browserInfo = "Unknown Browser";
  
  if (ua.includes("Chrome") && !ua.includes("Edg")) {
    browserInfo = "Chrome";
  } else if (ua.includes("Safari") && !ua.includes("Chrome")) {
    browserInfo = "Safari";
  } else if (ua.includes("Firefox")) {
    browserInfo = "Firefox";
  } else if (ua.includes("Edg")) {
    browserInfo = "Edge";
  }
  
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(ua);
  const deviceType = isMobile ? "Mobile" : "Desktop";
  
  return `${browserInfo} on ${deviceType}`;
}

export function useVapi({ publicKey, assistantId }: UseVapiOptions): UseVapiReturn {
  const [status, setStatus] = useState<CallStatus>("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [callDuration, setCallDuration] = useState(0);
  const vapiRef = useRef<Vapi | null>(null);
  const durationRef = useRef(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);
  const wasConnectedRef = useRef(false);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const callStartTimeRef = useRef<Date | null>(null);

  const stopRingtone = useCallback(() => {
    if (ringtoneRef.current) {
      ringtoneRef.current.pause();
      ringtoneRef.current.currentTime = 0;
    }
  }, []);

  const startRingtone = useCallback(() => {
    if (!ringtoneRef.current) {
      ringtoneRef.current = new Audio(RINGTONE_URL);
      ringtoneRef.current.loop = true;
      ringtoneRef.current.volume = 0.5;
    }
    ringtoneRef.current.play().catch(console.error);
  }, []);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
        ? 'audio/webm;codecs=opus' 
        : MediaRecorder.isTypeSupported('audio/webm') 
          ? 'audio/webm' 
          : 'audio/ogg';
      
      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      callStartTimeRef.current = new Date();
      
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      mediaRecorder.start(1000);
      console.log("Audio recording started");
    } catch (error) {
      console.error("Failed to start audio recording:", error);
    }
  }, []);

  const stopRecordingAndSendEmail = useCallback(async () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") {
      return;
    }

    return new Promise<void>((resolve) => {
      const mediaRecorder = mediaRecorderRef.current!;
      
      mediaRecorder.onstop = async () => {
        try {
          const callEndTime = new Date();
          const callStartTime = callStartTimeRef.current || new Date();
          const duration = durationRef.current;
          
          const mimeType = mediaRecorder.mimeType || 'audio/webm';
          const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
          
          if (audioBlob.size > 0) {
            const formData = new FormData();
            const extension = mimeType.includes('webm') ? 'webm' : 'ogg';
            formData.append('audio', audioBlob, `call-recording.${extension}`);
            formData.append('callStartTime', callStartTime.toISOString());
            formData.append('callEndTime', callEndTime.toISOString());
            formData.append('duration', String(duration));
            formData.append('browserInfo', getBrowserInfo());
            
            const response = await fetch('/api/send-email', {
              method: 'POST',
              body: formData,
            });
            
            if (!response.ok) {
              const errorData = await response.json().catch(() => ({}));
              console.error("Failed to send email notification:", errorData);
            } else {
              console.log("Email sent with recording successfully");
            }
          }
        } catch (error) {
          console.error("Failed to send email with recording:", error);
        } finally {
          if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach(track => track.stop());
            mediaStreamRef.current = null;
          }
          audioChunksRef.current = [];
          callStartTimeRef.current = null;
          resolve();
        }
      };
      
      mediaRecorder.stop();
    });
  }, []);

  useEffect(() => {
    const vapi = new Vapi(publicKey);
    vapiRef.current = vapi;

    vapi.on("call-start", () => {
      stopRingtone();
      wasConnectedRef.current = true;
      setStatus("connected");
      setCallDuration(0);
      setIsMuted(false);
      durationRef.current = 0;
      
      startRecording();
      
      timerRef.current = setInterval(() => {
        durationRef.current += 1;
        setCallDuration(durationRef.current);
      }, 1000);
    });

    vapi.on("call-end", async () => {
      stopRingtone();
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      if (wasConnectedRef.current) {
        setStatus("ended");
        
        await stopRecordingAndSendEmail();
        
        if (durationRef.current > 0) {
          apiRequest("POST", "/api/calls", {
            duration: durationRef.current,
            status: "completed",
            endedAt: new Date().toISOString(),
          }).catch(console.error);
        }

        setTimeout(() => {
          setStatus("idle");
          setCallDuration(0);
          setIsMuted(false);
          durationRef.current = 0;
          wasConnectedRef.current = false;
        }, 2500);
      } else {
        setStatus("failed");
      }
    });

    vapi.on("volume-level", (level: number) => {
      setVolumeLevel(level);
    });

    vapi.on("error", (error: Error) => {
      console.error("VAPI Error:", error);
      stopRingtone();
      setStatus("failed");
      setIsMuted(false);
      wasConnectedRef.current = false;
      
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
      }
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    });

    return () => {
      stopRingtone();
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      }
      vapi.stop();
    };
  }, [publicKey, stopRingtone, startRecording, stopRecordingAndSendEmail]);

  const startCall = useCallback(async () => {
    if (!vapiRef.current) return;
    
    setStatus("connecting");
    setIsMuted(false);
    wasConnectedRef.current = false;
    startRingtone();
    try {
      await vapiRef.current.start(assistantId);
    } catch (error) {
      console.error("Failed to start call:", error);
      stopRingtone();
      setStatus("failed");
    }
  }, [assistantId, startRingtone, stopRingtone]);

  const resetStatus = useCallback(() => {
    setStatus("idle");
    setCallDuration(0);
    setIsMuted(false);
    durationRef.current = 0;
    wasConnectedRef.current = false;
  }, []);

  const endCall = useCallback(() => {
    if (!vapiRef.current) return;
    vapiRef.current.stop();
  }, []);

  const toggleMute = useCallback(() => {
    if (!vapiRef.current) return;
    const newMutedState = !isMuted;
    vapiRef.current.setMuted(newMutedState);
    setIsMuted(newMutedState);
  }, [isMuted]);

  return {
    status,
    isMuted,
    volumeLevel,
    callDuration,
    startCall,
    endCall,
    toggleMute,
    resetStatus,
  };
}
