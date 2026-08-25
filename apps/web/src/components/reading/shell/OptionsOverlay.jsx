import React, { useState } from "react";
import { ChevronLeft, ChevronRight, X, Contrast, Type, Check } from "lucide-react";

const OptionsOverlay = ({ onClose, theme, setTheme, textSize, setTextSize }) => {
  const [view, setView] = useState("main");

  return (
    <div
      className="options-overlay"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "white",
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        paddingTop: "20px",
        color: "black",
        fontFamily: "Arial, Helvetica, sans-serif"
      }}
    >
      <div style={{ width: "100%", display: "flex", justifyContent: "center", position: "relative", marginBottom: "30px", alignItems: "center" }}>
        {view !== "main" && (
          <button
            onClick={() => setView("main")}
            style={{
              position: "absolute",
              left: "30px",
              background: "none",
              border: "none",
              fontSize: "16px",
              fontWeight: "normal",
              cursor: "pointer",
              color: "inherit",
              padding: 0,
              display: "flex",
              alignItems: "center",
              gap: "8px"
            }}
          >
            <ChevronLeft size={20} />
            Options
          </button>
        )}
        <h1 style={{ fontSize: "24px", fontWeight: "normal", margin: 0, color: "inherit" }}>
          {view === "main" ? "Options" : view === "contrast" ? "Contrast" : "Text size"}
        </h1>
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            right: "30px",
            background: "none",
            border: "none",
            cursor: "pointer",
            color: "inherit",
            padding: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center"
          }}
        >
          <X size={28} />
        </button>
      </div>

      <div
        style={{
          width: "500px",
          maxWidth: "90%",
          border: "1px solid #e4e4e4",
          borderRadius: "4px",
          backgroundColor: "#fff"
        }}
      >
        {view === "main" && (
          <>
            <div style={optionItemStyle} onClick={() => setView("contrast")}>
              <div style={leftPartStyle}>
                <Contrast size={20} />
                <span>Contrast</span>
              </div>
              <ChevronRight size={20} />
            </div>

            <div style={{ ...optionItemStyle, borderTop: "1px solid #e4e4e4" }} onClick={() => setView("text-size")}>
              <div style={leftPartStyle}>
                <Type size={20} />
                <span>Text size</span>
              </div>
              <ChevronRight size={20} />
            </div>
          </>
        )}

        {view === "contrast" && (
          <>
            <div style={optionItemStyle} onClick={() => setTheme("default")}>
              <div style={leftPartStyle}><span>Black on white</span></div>
              {theme === "default" && <Check size={20} />}
            </div>
            <div style={{ ...optionItemStyle, borderTop: "1px solid #e4e4e4", borderBottom: "1px solid #e4e4e4" }} onClick={() => setTheme("white-on-black")}>
              <div style={leftPartStyle}><span>White on black</span></div>
              {theme === "white-on-black" && <Check size={20} />}
            </div>
            <div style={optionItemStyle} onClick={() => setTheme("yellow-on-black")}>
              <div style={leftPartStyle}><span>Yellow on black</span></div>
              {theme === "yellow-on-black" && <Check size={20} />}
            </div>
          </>
        )}

        {view === "text-size" && (
          <>
            <div style={optionItemStyle} onClick={() => setTextSize("regular")}>
              <div style={leftPartStyle}><span>Regular</span></div>
              {textSize === "regular" && <Check size={20} />}
            </div>
            <div style={{ ...optionItemStyle, borderTop: "1px solid #e4e4e4", borderBottom: "1px solid #e4e4e4" }} onClick={() => setTextSize("large")}>
              <div style={leftPartStyle}><span>Large</span></div>
              {textSize === "large" && <Check size={20} />}
            </div>
            <div style={optionItemStyle} onClick={() => setTextSize("extra-large")}>
              <div style={leftPartStyle}><span>Extra large</span></div>
              {textSize === "extra-large" && <Check size={20} />}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const optionItemStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  padding: "16px 20px",
  cursor: "pointer",
  backgroundColor: "#fff"
};

const leftPartStyle = {
  display: "flex",
  alignItems: "center",
  gap: "16px",
  fontSize: "16px",
  color: "inherit"
};

export default OptionsOverlay;
