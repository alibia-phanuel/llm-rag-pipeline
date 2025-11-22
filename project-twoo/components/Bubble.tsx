import React from "react";

const Bubble = ({ message }) => {
  const { content, role } = message;
  return <div className={`Bubble ${role}`}>{content}</div>;
};

export default Bubble;
