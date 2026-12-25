import React, { memo, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import { PageFoot, PageHead } from "../components/Page";
import "../light/light.css";

const translationIds = {
  English: "131",
  Chinese: "56",
  Japanese: "35",
  Urdu: "234",
  Tamil: "229",
  Korean: "36",
  Malay: "39",
  Hindi: "122",
  Sinhala: "228",
  Malayalam: "37",
  Russian: "45",
  French: "31",
  German: "27",
  Bosnian: "25",
  Cantonese: "56",
  "Bengali (Bangla)": "213",
  Hebrew: "233",
  "Kabyle (Amazigh)": "236",
};

const QuranEmbed = memo(function QuranEmbed({
  src,
  width,
  allow,
  frameborder,
  style,
  language,
}) {
  const embedUrl = new URL(src, window.location.origin);
  embedUrl.searchParams.set("translations", translationIds[language]);
  const verse = embedUrl.searchParams.get("verses") || "Quran", frame = useRef(null);

  // The card says how high it is. (quran.com has a script for this, but its few lines do not need
  // to run on this site.)
  useEffect(() => {
    const quran = "https://quran.com", ask = () => frame.current?.contentWindow?.postMessage({ type: "quran-embed:request-resize" }, "*");
    const answer = (event) => {
      if (event.origin !== quran || event.source !== frame.current?.contentWindow || event.data?.type !== "quran-embed:resize") return;
      const height = Math.ceil(Number(event.data.height));
      if (height > 0) frame.current.style.height = `${height}px`;
    };
    const card = frame.current;
    card.addEventListener("load", ask);
    window.addEventListener("message", answer);
    window.addEventListener("resize", ask);
    return () => { card.removeEventListener("load", ask); window.removeEventListener("message", answer); window.removeEventListener("resize", ask); };
  }, []);

  return (
    <iframe
      ref={frame}
      src={embedUrl.toString()}
      title={`${verse} in ${language}`}
      width={width || "100%"}
      data-quran-embed="true"
      className="as-taken"
      allow={allow || "clipboard-write"}
      frameBorder={frameborder || "0"}
      style={style}
    />
  );
});

const NotesDocument = memo(function NotesDocument({ markdown, error, language }) {
  return <article className="reading notes-text">
    {error ? <p>Unable to load the notes right now.</p> : markdown ? <ReactMarkdown rehypePlugins={[rehypeRaw]} components={{ iframe: (props) => <QuranEmbed {...props} language={language} />, script: () => null }}>{markdown}</ReactMarkdown> : <p>Loading notes...</p>}
  </article>;
});

function Notes() {
  const [markdown, setMarkdown] = useState("");
  const [error, setError] = useState(false);
  const [language, setLanguage] = useState("English");
  const [pendingLanguage, setPendingLanguage] = useState("English");
  const [isLanguageMenuOpen, setIsLanguageMenuOpen] = useState(false);
  const languagePickerRef = useRef(null);

  const languageGroups = [
    { name: "Default", languages: ["English"] },
    {
      name: "East Asia",
      languages: ["Chinese", "Cantonese", "Japanese", "Korean"],
    },
    {
      name: "South Asia",
      languages: ["Urdu", "Hindi", "Tamil", "Sinhala", "Bengali (Bangla)"],
    },
    { name: "Southeast Asia", languages: ["Malay", "Malayalam"] },
    { name: "Europe", languages: ["Russian", "French", "German", "Bosnian"] },
    { name: "Other", languages: ["Hebrew", "Kabyle (Amazigh)"] },
  ];

  useEffect(() => {
    fetch(`${process.env.PUBLIC_URL}/notes.md`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Unable to load notes.md");
        }
        return response.text();
      })
      .then(setMarkdown)
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    const closeLanguageMenu = (event) => {
      if (
        languagePickerRef.current &&
        !languagePickerRef.current.contains(event.target)
      ) {
        setIsLanguageMenuOpen(false);
        setPendingLanguage(language);
      }
    };

    document.addEventListener("mousedown", closeLanguageMenu);
    return () => document.removeEventListener("mousedown", closeLanguageMenu);
  }, [language]);

  useEffect(() => { document.title = "Notes | doaor"; }, []);

  return <main className="page notes" id="top">
    <PageHead title="Notes" />
    <div className="page-body notes-body">
      <div className="language-picker" ref={languagePickerRef}>
        <span className="language-picker-label">Translation language</span>
        <button
          type="button"
          className={`language-picker-trigger ${
            isLanguageMenuOpen ? "is-open" : ""
          }`}
          aria-expanded={isLanguageMenuOpen}
          aria-haspopup="listbox"
          onClick={() => setIsLanguageMenuOpen((isOpen) => !isOpen)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setIsLanguageMenuOpen(false);
            }
          }}
        >
          <span>{language}</span>
          <span className="language-picker-arrow" aria-hidden="true" />
        </button>

        <div
          className={`language-menu ${isLanguageMenuOpen ? "is-open" : ""}`}
          role="listbox"
          aria-label="Translation languages"
          onWheel={(event) => event.stopPropagation()}
          onTouchMove={(event) => event.stopPropagation()}
        >
          {languageGroups.map((group) => (
            <div className="language-group" key={group.name}>
              <div className="language-group-title">{group.name}</div>
              {group.languages.map((option) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={pendingLanguage === option}
                  className={`language-option ${
                    pendingLanguage === option ? "is-selected" : ""
                  }`}
                  key={option}
                  onClick={() => {
                    setPendingLanguage(option);
                    setLanguage(option);
                    setIsLanguageMenuOpen(false);
                  }}
                >
                  <span>{option}</span>
                  {pendingLanguage === option && (
                    <span className="language-option-check" aria-hidden="true">
                      &#10003;
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
      <NotesDocument markdown={markdown} error={error} language={language} />
    </div>
    <PageFoot />
  </main>;
}

export default Notes;
