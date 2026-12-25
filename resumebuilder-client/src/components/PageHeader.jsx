/** The top of a page: small label, big heading, one line of text and the page's main buttons. */
const PageHeader = ({ eyebrow, title, children, actions }) => (
  <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-2 text-[34px] md:text-[46px] font-extrabold leading-[1.02] tracking-[-0.02em]">{title}</h1>
      <p className="text-ink-soft mt-2">{children}</p>
    </div>
    {actions}
  </div>
);

export default PageHeader;
