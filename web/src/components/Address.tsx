import { useState } from "react";
import { accountUrl, contractUrl, short } from "../lib/format.js";

/** A named or shortened address with a copy button and an explorer link. */
export function Address({ id, name }: { id: string; name?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(id).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <span className="address">
      {name && <strong>{name}</strong>}
      <a href={id.startsWith("C") ? contractUrl(id) : accountUrl(id)} target="_blank" rel="noreferrer" title={id}>
        {short(id)}
      </a>
      <button type="button" className="copy" onClick={copy} aria-label={`Copy ${name ?? ""} address`}>
        {copied ? "copied" : "copy"}
      </button>
    </span>
  );
}
