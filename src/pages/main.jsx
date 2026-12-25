import React, { useEffect } from "react";
import { Pill } from "../components/Page";
import { useArabic, useTint } from "../light/ReadingTools";
import { VERSE } from "../light/library";
import "../light/light.css";

// The first page of Light: one verse, that comes into the light word by word.
export default function Main() {
  useTint();
  useEffect(() => { document.title = "Light | doaor"; }, []);
  const words = VERSE.arabic.split(" "), there = useArabic();
  return <main className="page verse" id="top" data-waiting={there ? undefined : ""}>
    <h1 lang="ar" dir="rtl">{words.map((word, i) => <React.Fragment key={i}><span style={{ "--i": i }}>{word}</span>{i < words.length - 1 && " "}</React.Fragment>)}</h1>
    <p className="verse-english">{VERSE.english}</p>
    <p className="verse-where">{VERSE.where}</p>
    <nav className="pills" aria-label="Into the library"><Pill main href="/light">Read in the light</Pill><Pill href="/light/signs">The signs in the horizons</Pill></nav>
  </main>;
}
