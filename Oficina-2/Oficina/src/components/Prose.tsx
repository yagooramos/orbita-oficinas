/**
 * Prose — Markdown Claude wrote. Somebody else may have had a say in it, so
 * its HTML is shown as text, its images as links, and only web and mail links
 * can be followed.
 */

import React, { memo } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import '../styles/prose.css'

const External: React.FC<{ href?: string; children?: React.ReactNode }> = ({ href, children }) =>
  href && /^(https?:|mailto:)/i.test(href) ? <a href={href} target="_blank" rel="noreferrer noopener">{children}</a> : <span>{children}</span>

const COMPONENTS: Components = {
  a: ({ href, children }) => <External href={href}>{children}</External>,
  img: ({ src, alt }) => <External href={typeof src === 'string' ? src : undefined}>{alt || String(src ?? '')}</External>,
}
const PLUGINS = [remarkGfm]

const Prose: React.FC<{ text: string }> = ({ text }) => (
  <div className="prose"><Markdown remarkPlugins={PLUGINS} components={COMPONENTS}>{text}</Markdown></div>
)

export default memo(Prose)
