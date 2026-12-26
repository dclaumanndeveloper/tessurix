use oxc::{
    allocator::Allocator,
    codegen::Codegen,
    parser::Parser,
    semantic::SemanticBuilder,
    span::SourceType,
    transformer::{JsxRuntime, TransformOptions, Transformer},
};
use std::{error::Error, fs, path::Path, time::Instant};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

fn compile(path: &Path, source: &str) -> Result<String> {
    let arena = Allocator::default();
    let parsed = Parser::new(&arena, source, SourceType::from_path(path)?).parse();
    if !parsed.diagnostics.is_empty() {
        return Err(format!("{}: {:?}", path.display(), parsed.diagnostics).into());
    }
    let mut program = parsed.program;
    let analysis = SemanticBuilder::new().with_enum_eval(true).build(&program);
    let mut options = TransformOptions::default();
    options.jsx.runtime = JsxRuntime::Classic;
    options.jsx.pragma = Some("h".into());
    options.jsx.pragma_frag = Some("Fragment".into());
    options.jsx.pure = false;
    let result = Transformer::new(&arena, path, &options)
        .build_with_scoping(analysis.semantic.into_scoping(), &mut program);
    if !result.diagnostics.is_empty() {
        return Err(format!("{}: {:?}", path.display(), result.diagnostics).into());
    }
    Ok(Codegen::new().build(&program).code)
}

use std::{
    collections::BTreeMap,
    hash::{DefaultHasher, Hash, Hasher},
};

type Index = BTreeMap<String, (u64, u64)>;
fn fingerprint(bytes: &[u8]) -> u64 {
    let mut hash = DefaultHasher::new();
    bytes.hash(&mut hash);
    hash.finish()
}
struct Build {
    previous: Index,
    next: Index,
    version: u64,
    reused: usize,
    full: bool,
}
impl Build {
    fn visit(&mut self, src: &Path, out: &Path) -> Result<()> {
        fs::create_dir_all(out)?;
        for entry in fs::read_dir(src)? {
            let item = entry?;
            let path = item.path();
            let mut dest = out.join(item.file_name());
            let kind = item.file_type()?;
            if kind.is_dir() {
                self.visit(&path, &dest)?;
                continue;
            }
            if !kind.is_file() {
                continue;
            }
            let ts = match path.extension().and_then(|s| s.to_str()) {
                Some("ts" | "tsx") if !path.to_string_lossy().ends_with(".d.ts") => true,
                Some("css" | "html") => false,
                _ => continue,
            };
            if ts {
                dest.set_extension("js");
            }
            let key = dest.to_string_lossy().to_string();
            if self.next.contains_key(&key) {
                return Err(format!("Duplicate output: {key}").into());
            }
            let source = fs::read(&path)?;
            let input = fingerprint(&source)
                ^ self.version
                ^ fingerprint(path.to_string_lossy().as_bytes());
            if !self.full
                && let Some(&(old, output)) = self.previous.get(&key)
                && old == input
                && fs::read(&dest).is_ok_and(|bytes| fingerprint(&bytes) == output)
            {
                self.reused += 1;
                self.next.insert(key, (input, output));
                continue;
            }
            let bytes = if ts {
                compile(&path, std::str::from_utf8(&source)?)?.into_bytes()
            } else {
                source
            };
            fs::write(&dest, &bytes)?;
            self.next.insert(key, (input, fingerprint(&bytes)));
        }
        Ok(())
    }
}
fn main() -> Result<()> {
    let start = Instant::now();
    let file = Path::new(".tessurix/compiler-index.json");
    let previous = fs::read(file)
        .ok()
        .and_then(|data| serde_json::from_slice(&data).ok())
        .unwrap_or_default();
    let mut build = Build {
        previous,
        next: Index::new(),
        version: fingerprint(include_bytes!("main.rs"))
            ^ fingerprint(include_bytes!("../Cargo.lock")),
        reused: 0,
        full: std::env::args().any(|s| s == "--full"),
    };
    build.visit(Path::new("src"), Path::new("dist"))?;
    if build.previous != build.next {
        fs::create_dir_all(".tessurix")?;
        fs::write(file, serde_json::to_vec(&build.next)?)?;
    }
    println!(
        "Tessurix · {:?} · reused {}/{}",
        start.elapsed(),
        build.reused,
        build.next.len()
    );
    Ok(())
}
#[test]
fn transforms_tsx() {
    let path = Path::new("view.tsx");
    let js = compile(
        path,
        "const x: number = 1; export const el = <div>{x}</div>",
    )
    .unwrap();
    assert!(js.contains("h(\"div\"") && !js.contains(": number"));
    assert!(compile(path, "const x = <><b/></>").unwrap().contains("h(Fragment"));
    assert!(compile(path, "const x = <div>").is_err());
}
