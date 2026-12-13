import { forwardRef, useLayoutEffect, useRef, useState } from "react";
import { TEMPLATES } from "./Templates.jsx";
import { PAGE_MIN_HEIGHT, PAGE_WIDTH } from "./TemplateParts.jsx";

export const DEFAULT_COLORS = ["#EEF2F6", "#D9E1EA", "#B7C4D3", "#1F3A5F", "#1A2233"];

// All templates are drawn at 800px wide. "containerWidth" scales the preview to fit,
// and the wrapper takes the scaled height so there is no empty space under it.
const RenderResume = forwardRef(({ templateId, resumeData, colorPalette, containerWidth }, ref) => {
  const colors = colorPalette && colorPalette.length === 5 ? colorPalette : DEFAULT_COLORS;
  const scale = containerWidth ? containerWidth / PAGE_WIDTH : 1;
  const Template = (TEMPLATES.find((t) => t.id === templateId) || TEMPLATES[0]).Component;

  const innerRef = useRef(null);
  const [height, setHeight] = useState(PAGE_MIN_HEIGHT);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return undefined;
    const update = () => setHeight(el.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const setRefs = (node) => {
    innerRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };

  return (
    <div style={{ width: PAGE_WIDTH * scale, height: height * scale, overflow: "hidden" }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: PAGE_WIDTH }}>
        <div ref={setRefs}>
          <Template resumeData={resumeData} colors={colors} />
        </div>
      </div>
    </div>
  );
});

export default RenderResume;
