import React, { useState } from 'react';

export function ExternalLink({ url, children }: { url: string; children?: React.ReactNode }) {
  const [message, setMessage] = useState('');
  async function act(copy: boolean) {
    try {
      setMessage('');
      if (copy) {
        await window.torbot.copyLink(url);
        setMessage('Copied');
      } else {
        await window.torbot.openExternal(url);
      }
    } catch {
      setMessage(copy ? 'Could not copy link' : 'Could not open link');
    }
  }
  return (
    <>
      <button className="external-link" type="button" title={url} onClick={() => act(false)}>
        {children || url}
      </button>{' '}
      <button type="button" onClick={() => act(true)}>
        Copy link
      </button>
      <span role="status">{message}</span>
    </>
  );
}
