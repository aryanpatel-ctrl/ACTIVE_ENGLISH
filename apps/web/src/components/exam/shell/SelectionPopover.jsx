import React, { useEffect, useState, useRef } from "react";
import { NotebookPen, Highlighter, Trash } from "lucide-react";

const SelectionPopover = () => {
  const [rect, setRect] = useState(null);
  const popoverRef = useRef(null);
  const [show, setShow] = useState(false);
  const [activeHighlightId, setActiveHighlightId] = useState(null);
  const [openNoteId, setOpenNoteId] = useState(null);

  const showRef = useRef(show);
  const activeHighlightIdRef = useRef(null);
  const isPointerDownRef = useRef(false);
  const selectionTimeoutRef = useRef(null);

  useEffect(() => {
    activeHighlightIdRef.current = activeHighlightId;
  }, [activeHighlightId]);

  useEffect(() => {
    showRef.current = show;
  }, [show]);

  useEffect(() => {
    const handleGlobalClick = (e) => {
      const target = e.target;
      const noteIcon = target.closest('.ielts-note-icon');
      if (noteIcon && noteIcon.parentElement) {
        const highlightId = noteIcon.parentElement.dataset.highlightId;
        if (highlightId) {
          setOpenNoteId(prev => prev === highlightId ? null : highlightId);
        }
        return;
      }
    };
    document.addEventListener("click", handleGlobalClick);
    return () => document.removeEventListener("click", handleGlobalClick);
  }, []);

  useEffect(() => {
    const handlePointerDown = (e) => {
      isPointerDownRef.current = true;
      const target = e.target;
      if (target.closest('.selection-popover-container') || target.closest('.ielts-sticky-note') || target.closest('.ielts-note-icon')) {
        return; 
      }
      setShow(false);
      setActiveHighlightId(null);
    };

    const handlePointerUp = (e) => {
      isPointerDownRef.current = false;
      const target = e.target;
      if (target.closest('.selection-popover-container') || target.closest('.ielts-sticky-note') || target.closest('.ielts-note-icon')) {
        return; 
      }

      let highlightEl = target;
      while (highlightEl && highlightEl !== document.body) {
        if (highlightEl.classList && highlightEl.classList.contains("ielts-highlight")) {
          break;
        }
        highlightEl = highlightEl.parentElement;
      }

      const selection = window.getSelection();
      const isDraggingSelection = selection && !selection.isCollapsed && selection.toString().trim() !== "";

      if (highlightEl && highlightEl.classList.contains("ielts-highlight") && !isDraggingSelection) {
        selection?.removeAllRanges(); 
        const r = highlightEl.getBoundingClientRect();
        setRect(r);
        setActiveHighlightId(highlightEl.dataset.highlightId || null);
        setShow(true);
        return;
      }

      checkSelectionDebounced();
    };

    const handleSelectionChange = () => {
      if (activeHighlightIdRef.current) return;
      if (isPointerDownRef.current) return;
      checkSelectionDebounced();
    };

    const checkSelectionDebounced = () => {
      if (selectionTimeoutRef.current) clearTimeout(selectionTimeoutRef.current);
      
      selectionTimeoutRef.current = setTimeout(() => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.toString().trim() === "") {
          if (!activeHighlightIdRef.current) {
            setShow(false);
          }
          return;
        }

        const checkNode = (node) => {
          if (!node) return { valid: false, announcement: false };
          const el = node.nodeType === 3 ? node.parentElement : node;
          return {
            valid: !!el?.closest("[class*='-test-transcripts'], [class*='question-container'], [class*='ielts-reading-transcript']"),
            announcement: !!el?.closest("[class*='part-announcement'], [id*='part-announcement'], [class*='-heading']")
          };
        };

        const anchorCheck = checkNode(selection.anchorNode);
        const focusCheck = checkNode(selection.focusNode);
        
        let commonCheck = { valid: true, announcement: false };
        let intersectsAnnouncement = false;
        if (selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          commonCheck = checkNode(range.commonAncestorContainer);
          
          if (range.commonAncestorContainer.nodeType === 1) {
            const container = range.commonAncestorContainer;
            const badNodes = container.querySelectorAll("[class*='part-announcement'], [id*='part-announcement'], [class*='-heading']");
            for (let i = 0; i < badNodes.length; i++) {
              if (selection.containsNode(badNodes[i], true)) {
                intersectsAnnouncement = true;
                break;
              }
            }
          }
        }

        if (!anchorCheck.valid || !focusCheck.valid || anchorCheck.announcement || focusCheck.announcement || commonCheck.announcement || intersectsAnnouncement) {
          setShow(false);
          return;
        }
        
        try {
          const range = selection.getRangeAt(0);
          const r = range.getBoundingClientRect();
          
          const rects = range.getClientRects();
          const firstVisibleRect = Array.from(rects).find(rect => rect.top > 64) || r;
          
          if (r.width > 0 && r.height > 0) {
            setRect(firstVisibleRect);
            setActiveHighlightId(null);
            setShow(true);
          }
        } catch {
          // Selection boundary errors can happen normally; silently ignore
        }
      }, 50); 
    };

    const handleScroll = () => {
      if (!showRef.current || !popoverRef.current) return;
      
      let newRect = null;
      if (activeHighlightIdRef.current) {
        const el = document.querySelector(`.ielts-highlight[data-highlight-id="${activeHighlightIdRef.current}"]`);
        if (el) newRect = el.getBoundingClientRect();
      } else {
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          const r = range.getBoundingClientRect();
          const rects = range.getClientRects();
          newRect = Array.from(rects).find(rect => rect.top > 64) || r;
        }
      }
      
      if (newRect) {
        const arrow = popoverRef.current.querySelector('div');
        if (arrow) {
          if (newRect.top < 200) {
            arrow.style.bottom = '';
            arrow.style.borderRight = '';
            arrow.style.borderBottom = '';
            arrow.style.top = '-6px';
            arrow.style.borderLeft = '1px solid #ccc';
            arrow.style.borderTop = '1px solid #ccc';
          } else {
            arrow.style.top = '';
            arrow.style.borderLeft = '';
            arrow.style.borderTop = '';
            arrow.style.bottom = '-6px';
            arrow.style.borderRight = '1px solid #ccc';
            arrow.style.borderBottom = '1px solid #ccc';
          }
        }
        popoverRef.current.style.top = `${newRect.top < 200 ? newRect.bottom + 14 : newRect.top - 64}px`;
        popoverRef.current.style.left = `${newRect.left + newRect.width / 2}px`;
        
        const isVisible = newRect.top > 110 && newRect.bottom < (window.innerHeight - 40);
        popoverRef.current.style.opacity = isVisible ? "1" : "0";
        popoverRef.current.style.pointerEvents = isVisible ? "auto" : "none";
        popoverRef.current.style.transition = "opacity 0.1s ease-in-out";
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("pointerup", handlePointerUp);
    document.addEventListener("selectionchange", handleSelectionChange);
    document.addEventListener("keyup", checkSelectionDebounced);
    window.addEventListener("scroll", handleScroll, { capture: true, passive: true });

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("selectionchange", handleSelectionChange);
      document.removeEventListener("keyup", checkSelectionDebounced);
      window.removeEventListener("scroll", handleScroll, { capture: true });
    };
  }, []);

  const handleHighlight = (isNote = false) => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return null;
    
    try {
      const range = selection.getRangeAt(0);
      const highlightId = 'hlt-' + Date.now();
      
      const textNodes = [];
      const treeWalker = document.createTreeWalker(
        range.commonAncestorContainer,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode: function(node) {
            if (range.intersectsNode(node)) {
              if (node.textContent?.trim() === '') return NodeFilter.FILTER_SKIP;
              return NodeFilter.FILTER_ACCEPT;
            }
            return NodeFilter.FILTER_REJECT;
          }
        }
      );

      let currentNode = treeWalker.nextNode();
      if (!currentNode && range.commonAncestorContainer.nodeType === Node.TEXT_NODE) {
        currentNode = range.commonAncestorContainer;
      }
      
      while (currentNode) {
        textNodes.push(currentNode);
        currentNode = treeWalker.nextNode();
      }

      if (textNodes.length === 0) return null;

      let firstSpan = null;
      const spansToTag = new Set();

      textNodes.forEach((node, index) => {
        const isFirstNode = index === 0;
        const isLastNode = index === textNodes.length - 1;
        
        const startOffset = isFirstNode ? range.startOffset : 0;
        const endOffset = isLastNode ? range.endOffset : node.length;
        
        if (startOffset >= endOffset) return;

        const parentSpan = node.parentElement;
        if (parentSpan && parentSpan.classList.contains('ielts-highlight')) {
          spansToTag.add(parentSpan);
          if (!firstSpan) firstSpan = parentSpan;
          return;
        }
        
        const textToWrap = node.textContent?.substring(startOffset, endOffset) || '';
        const beforeText = node.textContent?.substring(0, startOffset) || '';
        const afterText = node.textContent?.substring(endOffset) || '';
        
        const span = document.createElement('span');
        span.className = 'ielts-highlight';
        span.style.backgroundColor = '#ffeb3b';
        span.style.color = 'black';
        span.style.cursor = 'pointer';
        
        span.appendChild(document.createTextNode(textToWrap));
        
        const parent = node.parentNode;
        if (parent) {
          if (beforeText) parent.insertBefore(document.createTextNode(beforeText), node);
          parent.insertBefore(span, node);
          if (afterText) parent.insertBefore(document.createTextNode(afterText), node);
          parent.removeChild(node);
        }
        
        spansToTag.add(span);
        if (!firstSpan) firstSpan = span;
      });
      
      spansToTag.forEach(span => {
        span.dataset.highlightId = highlightId;
        const oldIcon = span.querySelector('.ielts-note-icon');
        if (oldIcon && span !== firstSpan) {
           oldIcon.remove();
        }
      });

      if (firstSpan && isNote) {
        const fSpan = firstSpan;
        fSpan.style.position = 'relative';
        fSpan.dataset.hasNote = "true";
        fSpan.dataset.noteText = "";
        
        const oldIcon = fSpan.querySelector('.ielts-note-icon');
        if (oldIcon) oldIcon.remove();
        
        const icon = document.createElement('span');
        icon.className = 'ielts-note-icon';
        icon.style.position = 'absolute';
        icon.style.top = '-14px';
        icon.style.left = '-8px';
        icon.style.width = '20px';
        icon.style.height = '20px';
        icon.style.backgroundColor = '#d32f2f';
        icon.style.borderRadius = '3px';
        icon.style.display = 'flex';
        icon.style.alignItems = 'center';
        icon.style.justifyContent = 'center';
        icon.style.cursor = 'pointer';
        icon.style.zIndex = '10';
        icon.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>`;
        
        fSpan.insertBefore(icon, fSpan.firstChild);
      }
      
      selection.removeAllRanges();
      setShow(false);
      return firstSpan;
      
    } catch (e) {
      console.warn("Highlighting failed", e);
    }
    
    selection.removeAllRanges();
    setShow(false);
    return null;
  };

  const deleteHighlightById = (id) => {
    const spans = document.querySelectorAll(`.ielts-highlight[data-highlight-id="${id}"]`);
    spans.forEach(el => {
      const parent = el.parentNode;
      if (!parent) return;
      
      const noteIcon = el.querySelector('.ielts-note-icon');
      if (noteIcon) noteIcon.remove();
      
      while (el.firstChild) {
        parent.insertBefore(el.firstChild, el);
      }
      parent.removeChild(el);
      parent.normalize();
    });
  };

  const handleDeleteHighlight = () => {
    if (activeHighlightId) {
      if (openNoteId === activeHighlightId) setOpenNoteId(null);
      deleteHighlightById(activeHighlightId);
    }
    setShow(false);
    setActiveHighlightId(null);
  };

  const handleNote = () => {
    const span = handleHighlight(true);
    if (span) {
      setOpenNoteId(span.dataset.highlightId || null);
    }
  };

  const activeNoteSpan = openNoteId ? document.querySelector(`.ielts-highlight[data-highlight-id="${openNoteId}"]`) : null;

  return (
    <>
      {show && rect && (
        <div
          ref={popoverRef}
          className="selection-popover-container"
          style={{
            position: "fixed",
            top: rect.top < 200 ? rect.bottom + 14 : rect.top - 64,
            left: rect.left + rect.width / 2,
            transform: "translateX(-50%)",
            zIndex: 99999,
            backgroundColor: "white",
            border: "1px solid #ccc",
            borderRadius: "4px",
            boxShadow: "0 2px 5px rgba(0,0,0,0.2)",
            display: "flex",
            flexDirection: "row",
            padding: "6px 12px",
            gap: "16px",
            color: "black"
          }}
        >
          <div 
            style={{
              position: "absolute",
              ...(rect.top < 200 ? {
                top: "-6px",
                borderLeft: "1px solid #ccc",
                borderTop: "1px solid #ccc",
              } : {
                bottom: "-6px",
                borderRight: "1px solid #ccc",
                borderBottom: "1px solid #ccc",
              }),
              left: "50%",
              transform: "translateX(-50%) rotate(45deg)",
              width: "10px",
              height: "10px",
              backgroundColor: "white",
            }}
          />
          
          {activeHighlightId ? (
            <button onClick={handleDeleteHighlight} style={btnStyle}>
              <div style={{ ...iconBoxStyle, backgroundColor: "transparent" }}>
                <Trash className="popover-icon-action" size={20} color="black" />
              </div>
              <span style={labelStyle}>Delete<br/>highlight</span>
            </button>
          ) : (
            <>
              <button onClick={handleNote} style={btnStyle}>
                <div style={{ ...iconBoxStyle, backgroundColor: "transparent" }}>
                  <NotebookPen className="popover-icon-action" size={20} color="#333" />
                </div>
                <span style={labelStyle}>Note</span>
              </button>
              
              <button onClick={() => handleHighlight(false)} style={btnStyle}>
                <div style={{ ...iconBoxStyle, backgroundColor: "transparent" }}>
                  <Highlighter className="popover-icon-action" size={20} color="#333" />
                </div>
                <span style={labelStyle}>Highlight</span>
              </button>
            </>
          )}
        </div>
      )}

      {activeNoteSpan && (
        <StickyNoteEditor 
          span={activeNoteSpan} 
          onClose={() => setOpenNoteId(null)} 
          onDelete={() => {
            deleteHighlightById(openNoteId);
            setOpenNoteId(null);
          }}
        />
      )}
    </>
  );
};

const StickyNoteEditor = ({ span, onClose, onDelete }) => {
  const [text, setText] = useState(span.dataset.noteText || "");
  const [rect, setRect] = useState(span.getBoundingClientRect());
  const stickyRef = useRef(null);
  
  useEffect(() => {
    const handleScroll = () => {
      if (stickyRef.current) {
        const r = span.getBoundingClientRect();
        stickyRef.current.style.top = `${Math.max(10, r.bottom + 10)}px`;
        stickyRef.current.style.left = `${Math.max(10, r.left)}px`;
        
        const isVisible = r.bottom > 90 && r.top < (window.innerHeight - 40);
        stickyRef.current.style.opacity = isVisible ? "1" : "0";
        stickyRef.current.style.pointerEvents = isVisible ? "auto" : "none";
        stickyRef.current.style.transition = "opacity 0.1s ease-in-out";
      }
    };
    window.addEventListener("scroll", handleScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", handleScroll, { capture: true });
  }, [span]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- tracked for the exam-shell refactor
    span.dataset.noteText = text;
  }, [text, span]);

  return (
    <div
      ref={stickyRef}
      className="ielts-sticky-note"
      style={{
        position: "fixed",
        top: Math.max(10, rect.bottom + 10),
        left: Math.max(10, rect.left),
        width: "250px",
        height: "250px",
        backgroundColor: "#ffff99",
        border: "1px solid #333",
        zIndex: 999999,
        display: "flex",
        flexDirection: "column",
        boxShadow: "0 4px 8px rgba(0,0,0,0.2)"
      }}
    >
      <button 
        onClick={onClose} 
        style={{ 
          position: "absolute", 
          top: "4px", 
          right: "4px", 
          width: "24px", 
          height: "24px", 
          border: "1px solid #333", 
          backgroundColor: "white", 
          cursor: "pointer", 
          fontWeight: "bold",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "black"
        }}
      >
        x
      </button>
      
      <textarea 
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
        style={{ 
          flex: 1, 
          backgroundColor: "transparent", 
          border: "none", 
          resize: "none", 
          padding: "16px", 
          paddingTop: "24px",
          outline: "none", 
          color: "black", 
          fontSize: "16px" 
        }}
      />
      
      <div style={{ 
        backgroundColor: "#777", 
        height: "40px", 
        borderTop: "1px solid #333", 
        display: "flex", 
        justifyContent: "flex-end", 
        alignItems: "center", 
        padding: "0 8px" 
      }}>
        <button 
          onClick={onDelete} 
          style={{ 
            backgroundColor: "white", 
            color: "#d32f2f", 
            border: "1px solid #333", 
            padding: "4px 16px", 
            borderRadius: "3px", 
            cursor: "pointer",
            fontWeight: "500",
            fontSize: "14px"
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
};

const btnStyle = {
  background: "none",
  border: "none",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  cursor: "pointer",
  gap: "4px",
  padding: "0"
};

const iconBoxStyle = {
  width: "24px",
  height: "24px",
  backgroundColor: "#333",
  borderRadius: "3px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center"
};

const labelStyle = {
  fontSize: "12px",
  fontWeight: "normal",
  color: "#333",
  fontFamily: "sans-serif",
  whiteSpace: "nowrap",
  textAlign: "center",
  lineHeight: "1.2"
};

export default SelectionPopover;
