import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import "./index.css";

function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState("login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [conversations, setConversations] = useState([]);
  const [selectedChat, setSelectedChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg] = useState("");

  useEffect(() => {
    checkUser();
  }, []);

  useEffect(() => {
    if (user) {
      fetchChats(user.id);
    }
  }, [user]);

  const checkUser = async () => {
    const { data } = await supabase.auth.getUser();

    if (data?.user) {
      setUser(data.user);
      setView("chatList");
    }
  };

  const login = async () => {
    if (!email || !password) {
      alert("Enter email and password");
      return;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      alert(error.message);
      return;
    }

    setUser(data.user);
    setView("chatList");
  };

  const fetchChats = async (userId) => {
    const { data: myChats, error } = await supabase
      .from("conversation_participants")
      .select("*")
      .eq("user_id", userId);

    if (error) {
      alert(error.message);
      return;
    }

    const finalChats = [];

    for (let chat of myChats || []) {
      const { data: participants } = await supabase
        .from("conversation_participants")
        .select("*")
        .eq("conversation_id", chat.conversation_id);

      const otherPerson = participants?.find((p) => p.user_id !== userId);

      const { data: lastMessages } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", chat.conversation_id)
        .order("created_at", { ascending: false })
        .limit(1);

      finalChats.push({
        ...chat,
        otherName: otherPerson?.display_name || "Unknown User",
        lastMessage: lastMessages?.[0]?.content || "No messages yet",
      });
    }

    setConversations(finalChats);
  };

  const openChat = async (chat) => {
    setSelectedChat(chat);
    setView("chat");

    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", chat.conversation_id)
      .order("created_at", { ascending: true });

    if (error) {
      alert(error.message);
      return;
    }

    setMessages(data || []);

    supabase
      .channel(`messages-${chat.conversation_id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${chat.conversation_id}`,
        },
        (payload) => {
          setMessages((prev) => [...prev, payload.new]);
          fetchChats(user.id);
        }
      )
      .subscribe();
  };

  const sendMessage = async () => {
    if (!newMsg.trim() || !selectedChat) return;

    const { error } = await supabase.from("messages").insert([
      {
        conversation_id: selectedChat.conversation_id,
        sender_id: user.id,
        content: newMsg.trim(),
      },
    ]);

    if (error) {
      alert(error.message);
      return;
    }

    setNewMsg("");
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setView("login");
    setConversations([]);
    setMessages([]);
    setSelectedChat(null);
  };

  if (view === "login") {
    return (
      <div className="app">
        <div className="login-card">
          <h1>Arham Chat</h1>
          <p>Login to continue</p>

          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button onClick={login}>Login</button>
        </div>
      </div>
    );
  }

  if (view === "chatList") {
    return (
      <div className="app">
        <div className="chat-list-card">
          <div className="topbar">
            <div>
              <h1>Chats</h1>
              <p>{user?.email}</p>
            </div>
            <button onClick={logout}>Logout</button>
          </div>

          {conversations.length === 0 ? (
            <p className="empty">No chats found. Check participants table.</p>
          ) : (
            conversations.map((c, i) => (
              <div
                key={c.id || i}
                className="chat-row"
                onClick={() => openChat(c)}
              >
                <div className="avatar">
                  {c.otherName?.charAt(0)?.toUpperCase() || "U"}
                </div>

                <div>
                  <h3>{c.otherName}</h3>
                  <p>{c.lastMessage}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (view === "chat") {
    return (
      <div className="app">
        <div className="chat-card">
          <div className="topbar">
            <button onClick={() => setView("chatList")}>Back</button>
            <div>
              <h2>{selectedChat?.otherName || "Conversation"}</h2>
              <p>{selectedChat?.lastMessage}</p>
            </div>
          </div>

          <div className="messages-box">
            {messages.map((m) => (
              <div
                key={m.id}
                className={
                  m.sender_id === user.id
                    ? "message my-message"
                    : "message other-message"
                }
              >
                {m.content}
              </div>
            ))}
          </div>

          <div className="send-box">
            <input
              placeholder="Type message..."
              value={newMsg}
              onChange={(e) => setNewMsg(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") sendMessage();
              }}
            />

            <button onClick={sendMessage}>Send</button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

export default App;