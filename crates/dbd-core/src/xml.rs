//! Minimal lossless DOM for the DBDesigner XML model format.
//!
//! DBDesigner stores everything in element attributes, so a generic tree that keeps
//! element order and attribute order is enough to round-trip the file while still
//! letting [`crate::model::Model`] extract typed data on top of it.

use quick_xml::events::{BytesStart, Event};
use quick_xml::Reader;
use thiserror::Error;

/// Default XML declaration used by DBDesigner models.
const DEFAULT_DECL: &str = r#"<?xml version="1.0" standalone="yes" ?>"#;

#[derive(Debug, Error)]
pub enum XmlError {
    #[error("XML parse error: {0}")]
    QuickXml(#[from] quick_xml::Error),
    #[error("XML attribute error: {0}")]
    Attr(#[from] quick_xml::events::attributes::AttrError),
    #[error("invalid UTF-8: {0}")]
    Utf8(#[from] std::str::Utf8Error),
    #[error("unexpected end of document")]
    UnexpectedEof,
    #[error("document has no root element")]
    NoRoot,
}

/// A parsed XML document: optional declaration plus a single root element.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Document {
    pub declaration: Option<String>,
    pub root: Element,
}

/// An XML element with its attributes in source order and its children.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Element {
    pub name: String,
    pub attributes: Vec<(String, String)>,
    pub children: Vec<Child>,
}

/// A child node: either a nested element or non-whitespace text.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Child {
    Element(Element),
    Text(String),
}

impl Element {
    /// Returns the value of the attribute `name`, if present.
    pub fn attr(&self, name: &str) -> Option<&str> {
        self.attributes
            .iter()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.as_str())
    }

    /// Returns the first direct child element named `name`.
    pub fn child(&self, name: &str) -> Option<&Element> {
        self.children.iter().find_map(|c| match c {
            Child::Element(e) if e.name == name => Some(e),
            _ => None,
        })
    }

    /// Iterates over direct child elements named `name`.
    pub fn children_named<'a>(&'a self, name: &'a str) -> impl Iterator<Item = &'a Element> + 'a {
        self.children.iter().filter_map(move |c| match c {
            Child::Element(e) if e.name == name => Some(e),
            _ => None,
        })
    }

    /// Recursively counts elements named `name` (including `self`).
    pub fn count_named(&self, name: &str) -> usize {
        let mut n = usize::from(self.name == name);
        for c in &self.children {
            if let Child::Element(e) = c {
                n += e.count_named(name);
            }
        }
        n
    }
}

impl Document {
    /// Parses an XML document from a string.
    pub fn parse(xml: &str) -> Result<Self, XmlError> {
        let mut reader = Reader::from_str(xml);
        reader.config_mut().trim_text(false);

        let mut buf = Vec::new();
        let mut declaration = None;
        let mut stack: Vec<Element> = Vec::new();
        let mut root: Option<Element> = None;

        loop {
            match reader.read_event_into(&mut buf)? {
                Event::Decl(_) => {
                    declaration = Some(DEFAULT_DECL.to_string());
                }
                Event::Start(e) => stack.push(element_from_start(&e)?),
                Event::Empty(e) => {
                    let el = element_from_start(&e)?;
                    append(&mut stack, &mut root, el);
                }
                Event::End(_) => {
                    let el = stack.pop().ok_or(XmlError::UnexpectedEof)?;
                    append(&mut stack, &mut root, el);
                }
                Event::Text(e) => {
                    let text = e.unescape()?.trim().to_string();
                    if !text.is_empty() {
                        if let Some(top) = stack.last_mut() {
                            top.children.push(Child::Text(text));
                        }
                    }
                }
                Event::CData(e) => {
                    let text = String::from_utf8_lossy(e.as_ref()).trim().to_string();
                    if !text.is_empty() {
                        if let Some(top) = stack.last_mut() {
                            top.children.push(Child::Text(text));
                        }
                    }
                }
                Event::Eof => break,
                // Comments, processing instructions, doctypes: not used by models.
                _ => {}
            }
            buf.clear();
        }

        if !stack.is_empty() {
            return Err(XmlError::UnexpectedEof);
        }

        Ok(Document {
            declaration,
            root: root.ok_or(XmlError::NoRoot)?,
        })
    }

    /// Serializes the document back to XML text.
    pub fn to_xml_string(&self) -> String {
        let mut out = String::new();
        out.push_str(self.declaration.as_deref().unwrap_or(DEFAULT_DECL));
        out.push('\n');
        write_element(&self.root, 0, &mut out);
        out
    }
}

impl std::fmt::Display for Document {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.to_xml_string())
    }
}

fn element_from_start(e: &BytesStart<'_>) -> Result<Element, XmlError> {
    let name = std::str::from_utf8(e.name().as_ref())?.to_string();
    let mut attributes = Vec::new();
    for attr in e.attributes() {
        let attr = attr?;
        let key = std::str::from_utf8(attr.key.as_ref())?.to_string();
        let value = decode_db_escape(&attr.unescape_value()?);
        attributes.push((key, value));
    }
    Ok(Element {
        name,
        attributes,
        children: Vec::new(),
    })
}

fn append(stack: &mut [Element], root: &mut Option<Element>, el: Element) {
    if let Some(parent) = stack.last_mut() {
        parent.children.push(Child::Element(el));
    } else if root.is_none() {
        *root = Some(el);
    }
}

fn write_element(el: &Element, depth: usize, out: &mut String) {
    let indent = "  ".repeat(depth);
    out.push_str(&indent);
    out.push('<');
    out.push_str(&el.name);
    for (k, v) in &el.attributes {
        out.push(' ');
        out.push_str(k);
        out.push_str("=\"");
        let encoded = encode_db_escape(v);
        escape_attr(&encoded, out);
        out.push('"');
    }

    match el.children.as_slice() {
        [] => {
            out.push_str(" />\n");
        }
        [Child::Text(text)] => {
            out.push('>');
            escape_text(text, out);
            out.push_str("</");
            out.push_str(&el.name);
            out.push_str(">\n");
        }
        children => {
            out.push_str(">\n");
            for child in children {
                match child {
                    Child::Element(e) => write_element(e, depth + 1, out),
                    Child::Text(text) => {
                        out.push_str(&"  ".repeat(depth + 1));
                        escape_text(text, out);
                        out.push('\n');
                    }
                }
            }
            out.push_str(&indent);
            out.push_str("</");
            out.push_str(&el.name);
            out.push_str(">\n");
        }
    }
}

/// Decodes DBDesigner's custom attribute escaping (`TDMMain.DecodeXMLText`):
/// `\n` -> CRLF, `\A` -> `"`, `\a` -> `'`, `\+` -> `&`, `\k` -> `<`, `\g` -> `>`,
/// `\\` -> `\`, and `\NNN` -> the character with decimal code NNN.
fn decode_db_escape(value: &str) -> String {
    let replaced = value.replace("\\n", "\r\n");
    let bytes = replaced.as_bytes();
    let mut out = String::with_capacity(replaced.len());
    let mut i = 0;

    while i < bytes.len() {
        if bytes[i] == b'\\' && i + 1 < bytes.len() {
            let next = bytes[i + 1];
            if next.is_ascii_digit() {
                let start = i + 1;
                let mut end = start;
                while end < bytes.len() && end < start + 3 && bytes[end].is_ascii_digit() {
                    end += 1;
                }
                if let Ok(code) = replaced[start..end].parse::<u32>() {
                    if let Some(ch) = char::from_u32(code) {
                        out.push(ch);
                    }
                }
                i = end;
                continue;
            }

            let mapped = match next {
                b'A' => Some('"'),
                b'a' => Some('\''),
                b'+' => Some('&'),
                b'k' => Some('<'),
                b'g' => Some('>'),
                b'\\' => Some('\\'),
                _ => None,
            };
            if let Some(ch) = mapped {
                out.push(ch);
                i += 2;
                continue;
            }

            // Unknown escape: keep the backslash and process the next char normally.
            out.push('\\');
            i += 1;
            continue;
        }

        let ch = replaced[i..].chars().next().expect("valid char boundary");
        out.push(ch);
        i += ch.len_utf8();
    }

    out
}

/// Reverses [`decode_db_escape`] before XML serialization (`TDMMain.EncodeText4XML`).
fn encode_db_escape(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        let code = ch as u32;
        if (127..=255).contains(&code) {
            out.push('\\');
            out.push_str(&code.to_string());
            continue;
        }
        match ch {
            '\r' => {}
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '"' => out.push_str("\\A"),
            '\'' => out.push_str("\\a"),
            '&' => out.push_str("\\+"),
            '<' => out.push_str("\\k"),
            '>' => out.push_str("\\g"),
            _ => out.push(ch),
        }
    }
    out
}

fn escape_attr(value: &str, out: &mut String) {
    for ch in value.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            _ => out.push(ch),
        }
    }
}

fn escape_text(value: &str, out: &mut String) {
    for ch in value.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            _ => out.push(ch),
        }
    }
}
