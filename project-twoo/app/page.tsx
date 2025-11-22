"use client";
import Image from "next/image";
import { useChat } from "@ai-sdk/react";
import logo from "../public/logo.png";
import {  FormEvent, useState } from "react";
import LoadingBubble from "@/components/LoadingBubble";
import PromptSuggestionRow from "@/components/PromptSuggestionRow";
import Bubble from "@/components/Bubble";
export default function Home() {
  const { messages, status, sendMessage } = useChat();
  const [input, setInput] = useState({});

  const noMessage = !messages || messages.length === 0;
  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    throw new Error("Function not implemented.");
  }



  const onPromptClick = (promptText: string) => {
    const msg = {
      id: crypto.randomUUID(),
      comtent: promptText,
      role: "user",
    };
    setInput(msg);
  };

  return (
    <main className="w-[80vw] h-[80vh]  main">
      <Image src={logo} alt="logo" width={120} height={120} />
      <section className={noMessage ? "" : "populated"}>
        {noMessage ? (
          <>
            <p className="starter-text">
              🤔
              <span className="pl-2">
                The Ultimate place for Formula One super fan! Ask chatAlibia
                anything about the fantastic topic of f1 racing and it will come
                back with the most up-to-date anwers. We hpe hope enjoy !
              </span>
            </p>
            <br />
            <PromptSuggestionRow onPromptClick={onPromptClick} />
          </>
        ) : (
          <>
            {/* map messages onto text bubbles*/}
            {messages.map((message, index) => (
              <Bubble key={`message-${index}`} message={message} />
            ))}
          </>
        )}
      </section>

      <form onSubmit={handleSubmit}>
        <div className="form-container">
          <input
            value={input}
            placeholder="Send a message..."
            onChange={(e) => setInput(e.target.value)}
            disabled={status !== "ready"}
          />
          <button type="submit" className="btn">
            send
          </button>
        </div>
      </form>
    </main>
  );
}
