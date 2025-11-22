import React from "react";
import PromptSuggestionButton from "./PromptSuggestionButton";

const PromptSuggestionRow = ({ onPromptClick }) => {
  const promps = [
    "What is the history of Formula 1 ?",
    "What is the history of Formula 1 ?",
    "What is the history of Formula 1 ?",
  ];
  return (
    <div className="prompt-suggestion-row">
      {promps.map((prompt, index) => (
        <PromptSuggestionButton
          key={`suggestion-${index}`}
          text={prompt}
          onClick={() => onPromptClick(prompt)}
        />
      ))}
    </div>
  );
};

export default PromptSuggestionRow;
