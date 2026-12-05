/**
 * Hiển thị HTML đã render sẵn từ TipTap JSON (cột content_html trong DB).
 * HTML sinh từ JSON qua renderContentHtml (text đã escape, URL đã lọc) nên an toàn để chèn.
 * Đặt trong phần tử có class `prose-ndq` để nhận style.
 */
export default function RichContent({ html, className = "" }: { html: string; className?: string }) {
  return <div className={`rich-content ${className}`.trim()} dangerouslySetInnerHTML={{ __html: html }} />;
}
