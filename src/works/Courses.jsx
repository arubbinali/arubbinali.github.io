import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FiArrowUpRight, FiChevronDown } from "react-icons/fi";
import softwareEngineering from "../assets/works/courses/software-engineering.webp";
import aiFoundations from "../assets/works/courses/ai-foundations.webp";
import generativeAi from "../assets/works/courses/generative-ai.webp";
import promptEngineering from "../assets/works/courses/prompt-engineering.webp";
import htmlCssJavascript from "../assets/works/courses/html-css-javascript.webp";
import python from "../assets/works/courses/python.webp";
import pythonFlask from "../assets/works/courses/python-flask.webp";
import generativeAiPython from "../assets/works/courses/generative-ai-python.webp";
import generativeAiCareer from "../assets/works/courses/generative-ai-career.webp";
import interviewPreparation from "../assets/works/courses/interview-preparation.webp";

const quiet = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const PICTURES = { "software-engineering": softwareEngineering, "ai-foundations": aiFoundations, "generative-ai": generativeAi, "prompt-engineering": promptEngineering, "html-css-javascript": htmlCssJavascript, python, "python-flask": pythonFlask, "generative-ai-python": generativeAiPython, "generative-ai-career": generativeAiCareer, "interview-preparation": interviewPreparation };
const pictureOf = (course) => PICTURES[course.slug];

// The certificates of the single courses in a program: a button, and below it all of them as soon as
// somebody wants to see them. `of` is the certificate they belong to.
export function useCourses() {
  const [open, setOpen] = useState(false), [there, setThere] = useState(false); // what the button says, and whether they still take up room
  const box = useRef(null), moving = useRef(null), wish = useRef(false);

  const turn = (to) => {
    if (wish.current === to) return;
    wish.current = to;
    const from = there || to !== true ? box.current.getBoundingClientRect().height : 0;
    flushSync(() => { setOpen(to); if (to) setThere(true); });
    moving.current?.cancel();
    if (quiet()) { setThere(to); return; }
    const full = box.current.scrollHeight;
    const go = moving.current = box.current.animate([{ height: `${from}px`, opacity: from ? getComputedStyle(box.current).opacity : 0 }, { height: `${to ? full : 0}px`, opacity: to ? 1 : 0 }], { duration: to ? 760 : 460, easing: "cubic-bezier(.3, .1, .1, 1)", fill: "forwards" });
    go.onfinish = () => { if (moving.current !== go) return; moving.current = null; if (!to) flushSync(() => setThere(false)); go.cancel(); };
  };

  // A link that leads to one of them opens all at once, so that the way there is right.
  useEffect(() => {
    const node = box.current;
    if (!node) return undefined;
    const reveal = () => { if (wish.current) return; wish.current = true; flushSync(() => { setOpen(true); setThere(true); }); };
    node.addEventListener("reveal", reveal);
    return () => node.removeEventListener("reveal", reveal);
  }, []);
  return { open, there, box, turn };
}

export function CoursesButton({ of, courses }) {
  return <button type="button" className="pill courses-button" aria-expanded={courses.open} aria-controls={`${of.id}-courses`} onClick={() => courses.turn(!courses.open)}>
    <span><span className="courses-word"><span aria-hidden={courses.open || undefined}>View</span><span aria-hidden={!courses.open || undefined}>Hide</span></span> course certificates ({of.courses.length})</span><FiChevronDown aria-hidden="true" />
  </button>;
}

export function Courses({ of, courses, onLook }) {
  return <section className="courses" id={`${of.id}-courses`} aria-label={`Course certificates of the ${of.title}`} ref={courses.box} hidden={!courses.there} inert={!courses.open || undefined}>
    <ol>{of.courses.map((course) => <li id={`${of.id}-${course.slug}`} key={course.slug}>
      <button type="button" aria-label={`Enlarge the ${course.title} certificate`} onClick={() => onLook({ title: course.title, image: pictureOf(course) })}><img className="as-taken" src={pictureOf(course)} width="1169" height="896" alt="" loading="lazy" /></button>
      <h3>{course.title}</h3>
      <p>{course.date}</p>
      <a href={course.href} target="_blank" rel="noreferrer" aria-label={`View the credential for ${course.title}`}>View credential<FiArrowUpRight aria-hidden="true" /></a>
    </li>)}</ol>
  </section>;
}
