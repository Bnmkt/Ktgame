import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { api, SOCKET_URL, SOCKET_PATH } from "../../api.js";

export function useQuizRoom(code, userId, spectator) {
  const [room, setRoom] = useState(null), [error, setError] = useState(""), [connected, setConnected] = useState(false), [clock, setClock] = useState(Date.now()), [sending, setSending] = useState(false);
  const [reactions, setReactions] = useState([]);
  const live = useRef(null), pending = useRef(null), inFlight = useRef(false), sequence = useRef(0), offset = useRef(0);
  const clockSamples = useRef([]);
  function accept(next) {
    if (live.current && live.current.code === next.code && live.current.revision > next.revision) return;
    if (live.current?.session?.id !== next.session?.id) sequence.current = 0;
    if (!clockSamples.current.length) offset.current = next.serverTime - Date.now(); live.current = next; setRoom(next);
  }
  useEffect(() => {
    let active = true, socket, retry, syncTimer;
    clockSamples.current = []; setReactions([]);
    live.current = null; pending.current = null; sequence.current = 0; setRoom(null); setError("");
    (async () => {
      const initial = await api(`/api/quiz/rooms/${code}${spectator ? "?spectator=1" : "/join"}`, spectator ? {} : { method: "POST", body: "{}" });
      if (!active) return; accept(initial);
      socket = io(`${SOCKET_URL || window.location.origin}/quiz`, { path: SOCKET_PATH, withCredentials: true,
        auth: callback => { api(`/api/quiz/rooms/${code}/stream`, { method: "POST", body: JSON.stringify({ spectator }), background: true, deduplicate: false }).then(data => { if (active) callback(data); }).catch(failure => { if (active) setError(failure.message); }); } });
      function syncClock() {
        const sent = Date.now();
        socket.timeout(4000).emit("quiz-clock", (error, data) => {
          if (error || !active || !Number.isFinite(data?.serverTime)) return;
          const received = Date.now(); clockSamples.current = [...clockSamples.current.slice(-4), { rtt: received - sent, offset: data.serverTime - (sent + received) / 2 }];
          offset.current = [...clockSamples.current].sort((a, b) => a.rtt - b.rtt)[0].offset;
        });
      }
      socket.on("connect", () => { if (active) { setConnected(true); setError(""); syncClock(); clearInterval(syncTimer); syncTimer = setInterval(syncClock, 15000); } });
      socket.on("disconnect", () => { if (active) setConnected(false); });
      socket.on("connect_error", failure => { if (!active) return; setConnected(false); setError("Connexion interrompue. Nouvelle tentative…"); clearTimeout(retry); retry = setTimeout(() => socket.connect(), 3000); });
      socket.on("quiz-reaction", row => { if (active) setReactions(values => [...values.filter(item => item.id !== row.id && item.playerId !== row.playerId && item.until > Date.now() + offset.current), row].slice(-16)); });
      socket.on("quiz-room", next => { if (active) accept(next); });
      socket.on("quiz-error", data => { if (active) setError(data.error); });
    })().catch(failure => { if (active) setError(failure.message); });
    const timer = setInterval(() => setClock(Date.now()), 200);
    return () => { active = false; clearInterval(timer); clearInterval(syncTimer); clearTimeout(retry); socket?.disconnect(); pending.current = null; };
  }, [code, userId, spectator]);
  async function act(type, payload = {}, background = false) {
    const snapshot = live.current;
    const data = await api(`/api/quiz/rooms/${code}/actions`, { method: "POST", background, deduplicate: false,
      body: JSON.stringify({ type, lobbyEpoch: snapshot?.lobbyEpoch, matchId: snapshot?.matchId ?? null, requestId: crypto.randomUUID(), sessionId: snapshot?.session?.id, phaseNumber: snapshot?.session?.phaseNumber, ...payload }) });
    accept(data); return data;
  }
  async function action(type, payload) { setError(""); try { return await act(type, payload); } catch (failure) { setError(failure.message); throw failure; } }
  async function pump() {
    if (inFlight.current) return;
    inFlight.current = true; setSending(true);
    try {
      while (pending.current) {
        const next = pending.current; pending.current = null;
        if (live.current?.session?.id !== next.id || !live.current.session.me?.canAnswer) continue;
        sequence.current = Math.max(sequence.current, live.current.session.me.answer.sequence) + 1;
        try { await act("answer", { answer: next.value, sequence: sequence.current }, true); setError(""); }
        catch (failure) { setError(failure.message); }
      }
    } finally { inFlight.current = false; setSending(false); }
  }
  function answer(value) { pending.current = { id: live.current?.session?.id, value }; pump(); }
  async function request(operation) { setError(""); try { const data = await api(`/api/quiz/rooms/${code}/${operation}`, { method: "POST", body: "{}" }); if (data.code) accept(data); return data; } catch (failure) { setError(failure.message); throw failure; } }
  return { reactions, room, error, connected, now: clock + offset.current, sending, action, answer, request, accept };
}
