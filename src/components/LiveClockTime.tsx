import React, { useEffect, useState } from 'react';

function getCurrentTimeString(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

export const LiveClockTime: React.FC<{ className?: string }> = React.memo(({ className = '' }) => {
  const [time, setTime] = useState<string>(getCurrentTimeString);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTime(getCurrentTimeString());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  return <span className={className}>{time}</span>;
});
