import { useEffect, useState, type FormEvent } from "react";
import { getGithubSnapshot, submitContact } from "./api";
import type { ApiError, GithubSnapshot } from "./types";

const expertise = [
  {
    number: "01",
    title: "Cloud & Infrastructure",
    text: "Designing resilient cloud platforms with Azure, Kubernetes, Terraform and infrastructure-as-code.",
    tags: ["Azure", "Terraform", "Kubernetes"],
  },
  {
    number: "02",
    title: "CI/CD & Automation",
    text: "Building reliable delivery pipelines that shorten feedback loops and make releases repeatable.",
    tags: ["Jenkins", "GitHub Actions", "Argo CD"],
  },
  {
    number: "03",
    title: "Observability & Reliability",
    text: "Creating measurable systems through monitoring, tracing, incident readiness and practical SRE.",
    tags: ["Prometheus", "Grafana", "Docker"],
  },
];

function App() {
  const [github, setGithub] = useState<GithubSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [formStatus, setFormStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [formMessage, setFormMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    getGithubSnapshot()
      .then((snapshot) => {
        if (active) setGithub(snapshot);
      })
      .catch((error: ApiError) => {
        if (active) setGithubError(error.message ?? "GitHub data is temporarily unavailable.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormStatus("sending");
    setFormMessage("");
    setFieldErrors({});
    const form = new FormData(event.currentTarget);
    try {
      const result = await submitContact({
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        subject: String(form.get("subject") ?? ""),
        message: String(form.get("message") ?? ""),
        companyWebsite: String(form.get("companyWebsite") ?? ""),
      });
      setFormStatus("success");
      setFormMessage(result.message);
      event.currentTarget.reset();
    } catch (error) {
      const apiError = error as ApiError;
      setFormStatus("error");
      setFormMessage(apiError.message ?? "The message could not be sent.");
      const errors: Record<string, string> = {};
      apiError.details?.fieldErrors?.forEach((item) => {
        errors[item.field] = item.message;
      });
      setFieldErrors(errors);
    }
  }

  const repositories = github?.repositories
    .filter((repository) => !repository.fork && !repository.archived)
    .slice(0, 6) ?? [];

  return (
    <div className="site-shell">
      <header className="nav">
        <a className="brand" href="#top" aria-label="Jad Ghribi home">
          <span className="brand-mark">JG</span>
          <span>JAD GHRIBI</span>
        </a>
        <nav className="nav-links" aria-label="Primary navigation">
          <a href="#work">Work</a>
          <a href="#expertise">Expertise</a>
          <a href="#about">About</a>
        </nav>
        <a className="nav-contact" href="#contact">Let&apos;s talk <span>↗</span></a>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-grid">
            <div className="hero-copy">
              <p className="eyebrow"><span /> DevOps & Cloud Engineer</p>
              <h1>Building systems<br />that <em>scale.</em></h1>
              <p className="hero-lede">
                I engineer reliable cloud infrastructure, automate delivery,
                and turn complex operations into simple, repeatable systems.
              </p>
              <div className="hero-actions">
                <a className="button button-primary" href="#work">Explore my work <span>↓</span></a>
                <a className="button button-secondary" href="#contact">Get in touch</a>
              </div>
            </div>

            <div className="terminal-card" aria-label="Platform status">
              <div className="terminal-bar">
                <div className="terminal-dots"><span /><span /><span /></div>
                <span>deployment.yaml</span>
                <span className="terminal-status">PRODUCTION</span>
              </div>
              <div className="terminal-body">
                <p><b>apiVersion:</b> <i>apps/v1</i></p>
                <p><b>kind:</b> <i>Deployment</i></p>
                <p><b>metadata:</b></p>
                <p>&nbsp;&nbsp;<b>name:</b> <i>portfolio-platform</i></p>
                <p><b>spec:</b></p>
                <p>&nbsp;&nbsp;<b>replicas:</b> <i>3</i></p>
                <p>&nbsp;&nbsp;<b>strategy:</b></p>
                <p>&nbsp;&nbsp;&nbsp;&nbsp;<b>type:</b> <i>RollingUpdate</i></p>
                <div className="status-line">
                  <span className="pulse" />
                  <div><small>STATUS</small><strong>All systems operational</strong></div>
                  <span className="latency">99.9%</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="metrics" aria-label="Engineering focus">
          <div><strong>{github?.user.publicRepos ?? "—"}</strong><span>Public repositories</span></div>
          <div><strong>CI/CD</strong><span>Delivery automation</span></div>
          <div><strong>Cloud</strong><span>Azure & Kubernetes</span></div>
          <div><strong>IaC</strong><span>Reproducible systems</span></div>
        </section>

        <section className="section" id="expertise">
          <div className="section-heading">
            <p className="eyebrow"><span /> What I build</p>
            <h2>Engineering for<br /><em>production.</em></h2>
          </div>
          <div className="expertise-grid">
            {expertise.map((item) => (
              <article className="expertise-card" key={item.number}>
                <span className="card-number">{item.number}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
                <div className="tags">{item.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
              </article>
            ))}
          </div>
        </section>

        <section className="section work-section" id="work">
          <div className="section-heading work-heading">
            <div>
              <p className="eyebrow"><span /> Selected work</p>
              <h2>Open-source<br /><em>projects.</em></h2>
            </div>
            {github?.user.htmlUrl && (
              <a className="text-link" href={github.user.htmlUrl} target="_blank" rel="noreferrer">
                GitHub profile <span>↗</span>
              </a>
            )}
          </div>

          {loading && (
            <div className="state-card" role="status">
              <span className="spinner" /> Loading repositories…
            </div>
          )}
          {!loading && githubError && (
            <div className="state-card state-error" role="alert">
              <strong>Repositories unavailable</strong>
              <p>{githubError}</p>
            </div>
          )}
          {!loading && !githubError && repositories.length === 0 && (
            <div className="state-card">
              <strong>No public projects found</strong>
              <p>Check back soon for newly published work.</p>
            </div>
          )}
          {!loading && !githubError && repositories.length > 0 && (
            <div className="project-grid">
              {repositories.map((repository) => (
                <article className="project-card" key={repository.name}>
                  <div className="project-top">
                    <span className="repo-icon">{`</>`}</span>
                    <span className="stars">★ {repository.stars}</span>
                  </div>
                  <h3>{repository.name}</h3>
                  <p>{repository.description ?? "A cloud or software engineering project."}</p>
                  <div className="project-footer">
                    <span><i className={repository.language ? "" : "language-dot"} />{repository.language ?? "Project"}</span>
                    <a href={repository.url} target="_blank" rel="noreferrer" aria-label={`View ${repository.name}`}>↗</a>
                  </div>
                </article>
              ))}
            </div>
          )}
          {github?.stale && (
            <p className="stale-note">Showing cached GitHub data.</p>
          )}
        </section>

        <section className="section about-section" id="about">
          <div className="about-panel">
            <p className="eyebrow"><span /> About</p>
            <h2>Calm systems.<br /><em>Clear ownership.</em></h2>
            <p>
              I focus on dependable infrastructure, useful automation and the
              engineering practices that help teams ship confidently.
            </p>
          </div>
          <div className="stack-panel">
            <p>TECHNOLOGY STACK</p>
            <div className="stack-list">
              {["Azure", "Kubernetes", "Docker", "Terraform", "Jenkins", "GitHub Actions", "Linux", "Prometheus"].map((tech) => (
                <span key={tech}>{tech}</span>
              ))}
            </div>
          </div>
        </section>

        <section className="contact-section" id="contact">
          <div>
            <p className="eyebrow"><span /> Start a conversation</p>
            <h2>Let&apos;s build<br /><em>something reliable.</em></h2>
          </div>
          <form className="contact-form" onSubmit={handleSubmit}>
            <div className="form-row">
              <label>
                Name
                <input name="name" minLength={2} maxLength={80} required />
                {fieldErrors.name && <small>{fieldErrors.name}</small>}
              </label>
              <label>
                Email
                <input name="email" type="email" minLength={3} maxLength={120} required />
                {fieldErrors.email && <small>{fieldErrors.email}</small>}
              </label>
            </div>
            <label>
              Subject
              <input name="subject" minLength={3} maxLength={120} required />
              {fieldErrors.subject && <small>{fieldErrors.subject}</small>}
            </label>
            <label>
              Message
              <textarea name="message" minLength={10} maxLength={4000} required />
              {fieldErrors.message && <small>{fieldErrors.message}</small>}
            </label>
            <div className="honeypot" aria-hidden="true">
              <label>Company website<input name="companyWebsite" tabIndex={-1} autoComplete="off" /></label>
            </div>
            <button className="button button-primary" type="submit" disabled={formStatus === "sending"}>
              {formStatus === "sending" ? "Sending…" : "Send message"} <span>↗</span>
            </button>
            {formMessage && (
              <p className={`form-status ${formStatus}`} role="status">{formMessage}</p>
            )}
          </form>
        </section>
      </main>

      <footer>
        <a className="brand" href="#top"><span className="brand-mark">JG</span><span>JAD GHRIBI</span></a>
        <p>DevOps & Cloud Engineering</p>
        <p>© {new Date().getFullYear()}</p>
      </footer>
    </div>
  );
}

export default App;
