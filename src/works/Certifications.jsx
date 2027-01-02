import React, { useState } from "react";
import { FiMaximize2 } from "react-icons/fi";
import { PageFoot, PageHead, PageTree, Pill } from "../components/Page";
import Viewer from "../components/Viewer";
import { CERTIFICATIONS } from "../data/works.mjs";
import ibm from "../assets/works/certificate-ibm.webp";
import linux from "../assets/works/certificate-linux-unhatched.webp";
import pcap from "../assets/works/certificate-pcap.webp";
import pcep from "../assets/works/certificate-pcep.webp";
import DustText from "../components/DustText";
import { Courses, CoursesButton, useCourses } from "./Courses";

const PICTURES = { ibm: [ibm, 1400, 1079], linux: [linux, 1400, 1085], pcap: [pcap, 1400, 755], pcep: [pcep, 1400, 725] };
const TREE = CERTIFICATIONS.map((one) => ({ id: one.id, name: one.short, children: one.courses?.map((course) => ({ id: `${one.id}-${course.slug}`, name: course.short })) }));

// The sheet leans a little towards the pointer.
const lean = (event) => {
  if (event.pointerType !== "mouse") return;
  const box = event.currentTarget.getBoundingClientRect(), style = event.currentTarget.style;
  const x = (event.clientX - box.left) / box.width - 0.5, y = (event.clientY - box.top) / box.height - 0.5;
  style.setProperty("--lean-x", `${(-y * 5).toFixed(2)}deg`); style.setProperty("--lean-y", `${(x * 6).toFixed(2)}deg`);
};
const lie = (event) => { event.currentTarget.style.removeProperty("--lean-x"); event.currentTarget.style.removeProperty("--lean-y"); };

export default function Certifications() {
  const [large, setLarge] = useState(null), courses = useCourses();
  return <>
    <PageHead way={[["My works", "/works/"]]} title="Certifications">Professional programs and verified Python foundations. Every one of them can be checked with the people who issued it.</PageHead>
    <div className="page-body">
      <PageTree name="Certifications" items={TREE} />
      <div className="page-parts">{CERTIFICATIONS.map((one) => {
        const [src, width, height] = PICTURES[one.id];
        return <article className="part certificate" id={one.id} key={one.id}>
          <div className="certificate-sheet" data-rise=""><button type="button" aria-label={`Enlarge the ${one.title} certificate`} onPointerMove={lean} onPointerLeave={lie} onClick={() => setLarge(one)}>
            <img className="as-taken" src={src} width={width} height={height} alt={`${one.title} certificate`} loading="lazy" /><i aria-hidden="true"><FiMaximize2 /></i>
          </button></div>
          <div className="certificate-text" style={{ "--i": 1 }}>
            <DustText>{one.title}</DustText>
            <p className="certificate-line" data-rise="">{one.issuer.replace(" · ", ", ")}<br />{one.date}</p>
            <p data-rise="">{one.body}</p>
            <div className="pills" data-rise=""><Pill href={one.href}>View credential</Pill>{one.courses && <CoursesButton of={one} courses={courses} />}{one.docs !== false && one.id !== "ibm" && <Pill href={`/works/docs.html#${one.id}-docs`}>My notes</Pill>}</div>
          </div>
          {one.courses && <Courses of={one} courses={courses} onLook={setLarge} />}
        </article>;
      })}</div>
    </div>
    <PageFoot />
    {large && <Viewer label={large.title} onClose={() => setLarge(null)}><img className="as-taken" src={large.image} alt={`${large.title} certificate`} /></Viewer>}
  </>;
}
