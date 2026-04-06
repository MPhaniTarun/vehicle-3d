export const createLogger = ({ limit = 18, onUpdate }) => {
  const entries = [];

  const push = (message, level = "info") => {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      level,
      message,
      timestamp: new Date().toLocaleTimeString(),
    };

    entries.unshift(entry);
    if (entries.length > limit) {
      entries.length = limit;
    }

    onUpdate?.([...entries]);
    if (level === "error") {
      console.error(message);
    } else {
      console.log(message);
    }
  };

  return {
    info: (message) => push(message, "info"),
    warn: (message) => push(message, "warn"),
    error: (message) => push(message, "error"),
    snapshot: () => [...entries],
  };
};
