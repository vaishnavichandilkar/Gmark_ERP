import { useEffect } from 'react';

export function useDocumentMeta({ title, description }) {
  useEffect(() => {
    const fullTitle = title ? `${title} | Gmark SaaS Platform` : 'Gmark SaaS Platform';
    document.title = fullTitle;

    if (description) {
      let meta = document.querySelector('meta[name="description"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'description');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', description);
    }
  }, [title, description]);
}

