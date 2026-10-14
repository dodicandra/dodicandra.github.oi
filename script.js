// Global data variable
let portfolioData = null;

// Harus sama dengan breakpoint responsive di style.css
const MOBILE_BREAKPOINT_PX = 768;

// Load data from JSON file
async function loadData() {
  try {
    const response = await fetch("./data.json");
    if (!response.ok) throw new Error(`data.json responded with ${response.status}`);
    portfolioData = await response.json();
    initializePortfolio();
  } catch (error) {
    console.error("Error loading data:", error);
    // Use default data if JSON fails to load
    useDefaultData();
  }
}

// Thin-line icons, one stroke weight (styled by .btn-icon svg / .icon)
const ICONS = {
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>',
  mobile:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg>',
  web: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="16" rx="2.5" /><path d="M2.5 8.5h19M6 6.25h.01M8.5 6.25h.01" /></svg>',
  tools:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /><circle cx="12" cy="12" r="2.5" /></svg>',
};

// Double-bezel wrapper: outer shell + inner core with concentric radius
function bezel(content, { cellClass = "", coreClass = "" } = {}) {
  return `
        <div class="bezel ${cellClass}">
            <div class="bezel-core ${coreClass}">${content}</div>
        </div>
    `;
}

// Initialize portfolio with loaded data
function initializePortfolio() {
  if (!portfolioData) return;

  renderHeroSection();
  renderFloatingElements();
  renderSkills();
  renderLanguages();
  renderExperience();
  renderProjects();
  renderContact();
  initializeAnimations();
  observeActiveSection();
}

// Render Hero Section
function renderHeroSection() {
  const { personal } = portfolioData;

  document.querySelector(".hero-text h1 .name").textContent = personal.name;
}

// Render Floating Elements with dynamic animation
function renderFloatingElements() {
  const { personal } = portfolioData;
  const floatingContainer = document.getElementById("floating-elements");

  if (!floatingContainer || !personal.floatingSkills) return;

  // Posisi orbital tetap di luar batas foto — tidak menimpa gambar.
  // Persentase dihitung dari lebar kolom .hero-image, yang tepi kanannya sudah
  // menempel tepi container. Karena itu `right` tidak boleh negatif: nilai
  // negatif melempar pill ke luar viewport dan membuatnya terpotong.
  const orbitalPositions = [
    { top: "-6%", right: "30%" }, // atas tengah
    { top: "8%", right: "4%" }, // kanan atas
    { top: "55%", right: "0%" }, // kanan bawah
    { top: "105%", right: "28%" }, // bawah tengah
    { top: "92%", right: "82%" }, // bawah kiri
    { top: "5%", right: "92%" }, // kiri atas
  ];

  floatingContainer.innerHTML = personal.floatingSkills
    .map((skill, index) => {
      const position = orbitalPositions[index % orbitalPositions.length];
      const animationDelay = index * 1.5;

      return `
            <div class="float-item"
                 style="top: ${position.top};
                        right: ${position.right};
                        animation-delay: ${animationDelay}s;">
                ${skill}
            </div>
        `;
    })
    .join("");
}

// Render Skills Section
// Pick a category icon from its name; data.json has no icon field for skills
function skillIcon(category) {
  if (/mobile/i.test(category)) return ICONS.mobile;
  if (/web/i.test(category)) return ICONS.web;
  return ICONS.tools;
}

// "Firebase Services (Auth, Firestore)" -> name + detail line; also fixes "a,b" spacing
function renderSkillItem(item) {
  const text = String(item).replace(/,(?=\S)/g, ", ");
  const match = text.match(/^(.*?)\s*\((.+)\)\s*$/);
  const name = match ? match[1] : text;
  const detail = match ? `<span class="skill-detail">${match[2]}</span>` : "";

  return `<li><span class="skill-name">${name}</span>${detail}</li>`;
}

function renderSkillCard(skill, index) {
  const count = skill.items.length;

  return bezel(
    `
        <div class="skill-head">
            <div class="skill-top">
                <span class="skill-icon">${skillIcon(skill.category)}</span>
                <span class="skill-index">${String(index + 1).padStart(2, "0")}</span>
            </div>
            <h3>${skill.category}</h3>
            <p class="skill-count">${count} ${count === 1 ? "skill" : "skills"}</p>
        </div>
        <ul class="skill-list">${skill.items.map(renderSkillItem).join("")}</ul>
    `,
    { cellClass: "skill-cell", coreClass: "skill-card" },
  );
}

// Spotlight border: the shell's glow follows the cursor inside each card
function setupSkillSpotlight(grid) {
  grid.addEventListener("pointermove", (event) => {
    const cell = event.target.closest(".skill-cell");
    if (!cell) return;

    const rect = cell.getBoundingClientRect();
    cell.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    cell.style.setProperty("--my", `${event.clientY - rect.top}px`);
  });
}

function renderSkills() {
  const { skills } = portfolioData;
  const skillsGrid = document.querySelector(".skills-grid");

  if (!skillsGrid) return;

  if (!skills?.length) {
    skillsGrid.innerHTML = "";
    return;
  }

  skillsGrid.innerHTML = skills.map(renderSkillCard).join("");
  setupSkillSpotlight(skillsGrid);
}

// --- Programming languages --------------------------------------------------
// `level` is a 0-100 percentage. Bars stay empty until the card scrolls into
// view, then fill with a small stagger so the section reads as one motion.

const LEVEL_MIN = 0;
const LEVEL_MAX = 100;
const BAR_STAGGER_MS = 110;
const BAR_VISIBLE_RATIO = 0.35;

function clampLevel(level) {
  const numeric = Number(level);

  if (!Number.isFinite(numeric)) {
    console.error("Invalid language level, expected a number between 0 and 100:", level);
    return LEVEL_MIN;
  }

  return Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, Math.round(numeric)));
}

function renderLanguageCard(language, index) {
  const level = clampLevel(language.level);
  const accent = language.color || "var(--accent)";
  const note = language.note ? `<p class="language-note">${language.note}</p>` : "";

  return `
        <article class="language-card" style="--lang-accent: ${accent}; --lang-delay: ${index * BAR_STAGGER_MS}ms;">
            <div class="language-head">
                <span class="language-dot" aria-hidden="true"></span>
                <h3 class="language-name">${language.name}</h3>
                <span class="language-level">${level}%</span>
            </div>
            <div class="language-track" role="progressbar" aria-label="${language.name} proficiency"
                 aria-valuenow="${level}" aria-valuemin="${LEVEL_MIN}" aria-valuemax="${LEVEL_MAX}">
                <span class="language-fill" style="--lang-level: ${level}%;"></span>
            </div>
            ${note}
        </article>
    `;
}

// Fill each bar once, the first time its card becomes visible.
function observeLanguageBars(grid) {
  const observer = new IntersectionObserver(
    (entries, self) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-filled");
        self.unobserve(entry.target);
      });
    },
    { threshold: BAR_VISIBLE_RATIO },
  );

  grid.querySelectorAll(".language-card").forEach((card) => observer.observe(card));
}

function renderLanguages() {
  const { languages } = portfolioData;
  const grid = document.querySelector(".languages-grid");

  if (!grid) return;

  if (!languages?.length) {
    grid.innerHTML = "";
    return;
  }

  grid.innerHTML = languages.map(renderLanguageCard).join("");
  observeLanguageBars(grid);
}

// --- Date helpers -----------------------------------------------------------
// Dates in data.json use the "DD MM YYYY" format, or "present" for ongoing work.
// Durations are never stored — they are always derived from today's date.

const PRESENT = "present";
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_PER_YEAR = 12;
const DATE_PATTERN = /^(\d{2}) (\d{2}) (\d{4})$/;

// Parse "DD MM YYYY" into { year, month } (month is 1-12).
// Returns null for ongoing work, or undefined when the value cannot be parsed.
function parseWorkDate(value) {
  if (value === PRESENT) return null;

  const match = typeof value === "string" ? value.match(DATE_PATTERN) : null;

  if (!match) {
    console.error(`Invalid work date, expected "DD MM YYYY" or "${PRESENT}":`, value);
    return undefined;
  }

  const month = Number(match[2]);

  if (month < 1 || month > MONTHS_PER_YEAR) {
    console.error("Invalid month in work date:", value);
    return undefined;
  }

  return { year: Number(match[3]), month };
}

// Today, in the same shape parseWorkDate returns.
function currentMonth() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

// { year: 2024, month: 11 } -> "Nov 2024". Ongoing work renders as "Present".
function formatMonthYear(parsed) {
  if (parsed === null) return "Present";
  if (!parsed) return "";

  return `${MONTHS_SHORT[parsed.month - 1]} ${parsed.year}`;
}

// Absolute month index, so date comparisons and arithmetic stay timezone-free.
function toMonthIndex(parsed) {
  return parsed.year * MONTHS_PER_YEAR + parsed.month;
}

function pluralize(count, unit) {
  return `${count} ${unit}${count > 1 ? "s" : ""}`;
}

// LinkedIn-style inclusive duration: both the first and last month are counted.
function formatDuration(start, end) {
  if (!start) return "";

  const resolvedEnd = end === null ? currentMonth() : end;
  if (!resolvedEnd) return "";

  const months = Math.max(1, toMonthIndex(resolvedEnd) - toMonthIndex(start) + 1);
  const years = Math.floor(months / MONTHS_PER_YEAR);
  const remainingMonths = months % MONTHS_PER_YEAR;

  return [years > 0 ? pluralize(years, "yr") : "", remainingMonths > 0 ? pluralize(remainingMonths, "mo") : ""]
    .filter(Boolean)
    .join(" ");
}

// "Nov 2024 – Present · 1 yr 10 mos", or "" when either date is unusable.
function formatDateRange(startDate, endDate) {
  const start = parseWorkDate(startDate);
  const end = parseWorkDate(endDate);

  if (!start || end === undefined) return "";

  return [`${formatMonthYear(start)} – ${formatMonthYear(end)}`, formatDuration(start, end)]
    .filter(Boolean)
    .join(" · ");
}

// Newest first: ongoing roles lead, then by end date, then by start date.
// Unparseable dates sink to the bottom rather than scrambling the order.
function sortRolesByRecency(roles) {
  const rank = (value) => {
    const parsed = parseWorkDate(value);
    if (parsed === null) return Infinity;
    if (!parsed) return -Infinity;
    return toMonthIndex(parsed);
  };

  return [...roles].sort((a, b) => rank(b.endDate) - rank(a.endDate) || rank(b.startDate) - rank(a.startDate));
}

// Render a single role inside a company timeline
function renderRole(role) {
  const marker = role.icon
    ? `<div class="role-marker"><img src="${role.icon}" alt="${role.position}" onerror="this.style.display='none'"></div>`
    : `<div class="role-marker is-dot"></div>`;

  const place = [role.location, role.workMode].filter(Boolean).join(" · ");

  const timing = formatDateRange(role.startDate, role.endDate);

  const tasks = role.responsibilities?.length
    ? `<ul class="role-tasks">${role.responsibilities.map((task) => `<li>${task}</li>`).join("")}</ul>`
    : "";

  const skills = role.skills?.length
    ? `<div class="role-skills">${role.skills.map((skill) => `<span class="tag">${skill}</span>`).join("")}</div>`
    : "";

  return `
        <li class="role-item">
            ${marker}
            <div class="role-body">
                <h4 class="role-title">${role.position}</h4>
                ${timing ? `<p class="role-duration">${timing}</p>` : ""}
                ${place ? `<p class="role-location">${place}</p>` : ""}
                ${tasks}
                ${skills}
            </div>
        </li>
    `;
}

// Render Experience Section
function renderExperience() {
  const { experience } = portfolioData;
  const timeline = document.querySelector(".experience-timeline");

  if (!timeline) return;

  timeline.innerHTML = experience
    .map((exp) =>
      bezel(
        `
            <div class="company-header">
                <div class="company-monogram">${exp.monogram}</div>
                <div class="company-info">
                    <h3 class="company-name">${exp.company}</h3>
                    <p class="company-meta">${[exp.type, formatDateRange(exp.startDate, exp.endDate)].filter(Boolean).join(" · ")}</p>
                </div>
            </div>
            <ul class="role-list">
                ${sortRolesByRecency(exp.roles).map(renderRole).join("")}
            </ul>
        `,
        { cellClass: "experience-group" },
      ),
    )
    .join("");
}

// Render Projects Section
function renderProjects() {
  const { projects } = portfolioData;
  const projectsGrid = document.querySelector(".projects-grid");

  if (!projectsGrid) return;

  projectsGrid.innerHTML = projects
    .map((project) =>
      bezel(
        `
            <div class="project-image">
              <img src="${project.icon}" alt="${project.title} app screenshot" class="project-icon" loading="lazy" />
            </div>
            <div class="project-content">
                <h3>${project.title}</h3>
                <p>${project.description}</p>
                <div class="project-tags">
                    ${project.tags.map((tag) => `<span class="tag">${tag}</span>`).join("")}
                </div>
                <div class="project-links">
                    <a class="btn" href="${project.demoLink}" target="_blank" rel="noopener noreferrer">
                        <span>View project</span>
                        <span class="btn-icon">${ICONS.arrow}</span>
                    </a>
                </div>
            </div>
        `,
        { cellClass: "project-cell", coreClass: "project-card" },
      ),
    )
    .join("");
}

// Render Contact Section
function renderContact() {
  const { personal } = portfolioData;
  const contactInfo = document.querySelector(".contact-info");

  if (!contactInfo) return;

  const channels = [
    { label: "Email", value: personal.email, href: `mailto:${personal.email}`, isExternal: false },
    { label: "LinkedIn", value: "LinkedIn profile", href: personal.linkedin, isExternal: true },
    { label: "GitHub", value: "GitHub profile", href: personal.github, isExternal: true },
  ];

  contactInfo.innerHTML = channels
    .filter((channel) => channel.href)
    .map(
      (channel) => `
        <a class="contact-item" href="${channel.href}"${channel.isExternal ? ' target="_blank" rel="noopener noreferrer"' : ""}>
            <span class="contact-label">${channel.label}</span>
            <span class="contact-value">${channel.value}</span>
            <span class="btn-icon">${ICONS.arrow}</span>
        </a>
    `,
    )
    .join("");
}

// Mobile hamburger navigation
function setupMobileNav() {
  const toggle = document.getElementById("nav-toggle");
  const menu = document.getElementById("nav-links");

  if (!toggle || !menu) {
    console.warn("Mobile nav elements not found, skipping hamburger setup");
    return;
  }

  const setOpen = (isOpen) => {
    toggle.classList.toggle("is-open", isOpen);
    menu.classList.toggle("is-open", isOpen);
    document.body.classList.toggle("has-menu-open", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
  };

  const isOpen = () => menu.classList.contains("is-open");

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    setOpen(!isOpen());
  });

  // Tutup setelah memilih menu
  menu.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });

  // Tutup saat klik di luar area nav
  document.addEventListener("click", (event) => {
    if (isOpen() && !event.target.closest("nav")) setOpen(false);
  });

  // Tutup dengan tombol Escape
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) {
      setOpen(false);
      toggle.focus();
    }
  });

  // Reset state saat kembali ke layout desktop
  window.addEventListener("resize", () => {
    if (window.innerWidth > MOBILE_BREAKPOINT_PX && isOpen()) setOpen(false);
  });
}

const REVEAL_GROUPS = ".section-head, .skills-grid, .languages-grid, .experience-timeline, .projects-grid, .contact-info";
const REVEAL_STAGGER_MS = 90;
const REVEAL_STAGGER_WRAP = 4;
const REVEAL_VISIBLE_RATIO = 0.12;

// Initialize animations and interactions
function initializeAnimations() {
  // Smooth scroll animation
  document.querySelectorAll('a[href^="#"]:not(.skip-link)').forEach((anchor) => {
    anchor.addEventListener("click", function (e) {
      e.preventDefault();
      const target = document.querySelector(this.getAttribute("href"));
      if (target) {
        target.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    });
  });

  // Staggered fade-up as content enters the viewport
  const observer = new IntersectionObserver(
    (entries, self) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        self.unobserve(entry.target);
      });
    },
    { threshold: REVEAL_VISIBLE_RATIO, rootMargin: "0px 0px -8% 0px" },
  );

  document.querySelectorAll(REVEAL_GROUPS).forEach((group) => {
    Array.from(group.children).forEach((el, index) => {
      el.classList.add("reveal");
      el.style.setProperty("--reveal-delay", `${(index % REVEAL_STAGGER_WRAP) * REVEAL_STAGGER_MS}ms`);
      observer.observe(el);
    });
  });
}

// Highlight the nav link of the section currently in view
function observeActiveSection() {
  const links = document.querySelectorAll(".nav-links a[href^='#']");
  const linkById = new Map(Array.from(links, (link) => [link.getAttribute("href").slice(1), link]));

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((link) => link.removeAttribute("aria-current"));
        linkById.get(entry.target.id)?.setAttribute("aria-current", "true");
      });
    },
    // Band tipis di tengah viewport: hanya satu section yang aktif sekaligus
    { rootMargin: "-45% 0px -50% 0px" },
  );

  document.querySelectorAll("main section[id]").forEach((section) => observer.observe(section));
}

// Fallback default data if JSON fails to load
function useDefaultData() {
  console.warn("Using default data");
  // Ganti skeleton dengan pesan error yang jelas, jangan biarkan berkedip selamanya
  document.querySelectorAll(".loading-placeholder").forEach((placeholder) => {
    const message = document.createElement("p");
    message.className = "load-error";
    message.textContent = "This section couldn't load. Refresh the page to try again.";
    placeholder.replaceWith(message);
  });
  initializeAnimations();
}

// Profile image error handler
function handleProfileImageError() {
  const profileImg = document.getElementById("profile-img");
  if (profileImg) {
    profileImg.onerror = function () {
      this.src =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Crect fill='%23131313' width='400' height='400'/%3E%3Ctext x='50%25' y='50%25' font-size='80' fill='%23cfe08a' text-anchor='middle' dominant-baseline='middle' font-family='Georgia,serif' font-style='italic'%3EDC%3C/text%3E%3C/svg%3E";
    };
  }
}

// Initialize on page load
document.addEventListener("DOMContentLoaded", function () {
  setupMobileNav();
  handleProfileImageError();
  loadData();
});

// Export functions for testing (optional)
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    loadData,
    initializePortfolio,
  };
}
