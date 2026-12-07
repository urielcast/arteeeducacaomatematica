
    (async function () {
      async function loadBookData() {
        const inlineGeral = document.getElementById("book-data");
        if (inlineGeral && inlineGeral.textContent.trim().length > 10) {
          const base = JSON.parse(inlineGeral.textContent);
          const elImg = document.getElementById("book-images");
          const elPal = document.getElementById("book-palestrantes");
          const elAtv = document.getElementById("book-atividades");
          if (elImg && elImg.textContent.trim()) base.gallery = JSON.parse(elImg.textContent).gallery;
          if (elPal && elPal.textContent.trim()) base.palestrantes = JSON.parse(elPal.textContent).palestrantes;
          if (elAtv && elAtv.textContent.trim()) base.atividades = JSON.parse(elAtv.textContent).atividades;
          return base;
        }
        const [rGeral, rImg, rPal, rAtv] = await Promise.all([
          fetch("geral.json"),
          fetch("imagens.json"),
          fetch("palestrantes.json"),
          fetch("atividades.json"),
        ]);
        const [geral, imgData, palData, atvData] = await Promise.all([
          rGeral.json(),
          rImg.json(),
          rPal.json(),
          rAtv.json(),
        ]);
        geral.gallery = imgData.gallery || [];
        geral.palestrantes = palData.palestrantes || [];
        geral.atividades = atvData.atividades || [];
        return geral;
      }

      let DATA;
      try {
        DATA = await loadBookData();
      } catch (err) {
        const mainEl = document.getElementById("app-main");
        if (mainEl) {
          mainEl.innerHTML = `<div class="ficha-card"><h2>Não foi possível carregar os arquivos JSON</h2><p>Se você abriu o arquivo <code>index.html</code> modular diretamente pelo explorador de arquivos (<code>file://</code>), inicie um servidor local simples (ex.: <code>python3 -m http.server</code> ou VS Code Live Server) ou abra a versão autossuficiente em arquivo único.</p></div>`;
        }
        return;
      }
      const BNCC = DATA.bnccRef;
      const DIALOGUE = DATA.dialogue;
      const LIVRO_BASE = DATA.livroBase;
      const SAMPLE_QUIZ = DATA.sampleQuiz;
      const ALL_THEMES = [];
      DATA.chapters.forEach((ch) => {
        ch.themes.forEach((t) => ALL_THEMES.push(t));
      });

      const state = {
        view: "home",          // "home" | "bnccRef" | "bncc" | "favorites" | "chapter" | "theme"
        chapterNum: null,
        themeId: null,
        themeMode: "full",     // "full" | "classroom" | "planning"
        bnccRefTab: "efFinais",
        bnccSubMode: "habilidades",
        bnccYearFilter: "Todos",
        bnccUnitFilter: "Todas",
        quizIdx: 0,
        quizScore: 0,
        quizAnswered: null,  // "gerais" | "ef" | "em" | "habilidades"
        bnccRefQuery: "",
        bnccOnlyLinked: false,
        bnccTargetId: null,
        dialogueTab: "estacoes",
        stationRound: 1,
        stationPreset: "ef",
        stationThemes: ["1-1", "2-1", "3-1", "4-2", "8-1"],
        customStationImg: null,
        activeTopicNum: 1,
        gamePlan: {},
        search: "",
        stageFilter: "Todos",
        bnccQuery: "",
        homeLayout: "cards",
        galleryFilter: "all",
        speakerFilter: "all",
        activityFilter: "all",
        lightboxIdx: -1,
        theme: "light",
        fontSize: 16,
        openChapters: new Set([0, 1]),
        favorites: new Set(),
        checks: {},
      };

      try {
        const saved = JSON.parse(localStorage.getItem("aem-html5-state") || "{}");
        if (saved.theme) state.theme = saved.theme;
        if (saved.fontSize) state.fontSize = saved.fontSize;
        if (Array.isArray(saved.favorites)) state.favorites = new Set(saved.favorites);
        if (saved.checks && typeof saved.checks === "object") state.checks = saved.checks;
        if (saved.gamePlan && typeof saved.gamePlan === "object") state.gamePlan = saved.gamePlan;
      } catch (_) {}

      function persist() {
        try {
          localStorage.setItem("aem-html5-state", JSON.stringify({
            theme: state.theme,
            fontSize: state.fontSize,
            favorites: Array.from(state.favorites),
            checks: state.checks,
            gamePlan: state.gamePlan,
          }));
        } catch (_) {}
      }

      const $sidebar = document.getElementById("sidebar");
      const $overlay = document.getElementById("sidebar-overlay");
      const $nav = document.getElementById("sidebar-nav");
      const $main = document.getElementById("app-main");
      const $breadcrumb = { textContent: "" };
      const $topNavBtns = document.querySelectorAll("#topbar-primary-nav .top-nav-btn");
      function updateTopNav() {
        $topNavBtns.forEach((btn) => {
          const target = btn.getAttribute("data-nav");
          const isActive = state.view === target || (target === "home" && (state.view === "chapter" || state.view === "theme"));
          btn.classList.toggle("active", isActive);
        });
      }
      const $toast = document.getElementById("toast");
      const $themeBtn = document.getElementById("theme-cycle");
      const $progress = document.getElementById("read-progress");

      let toastTimer = null;
      function showToast(msg) {
        $toast.textContent = msg;
        $toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => $toast.classList.remove("show"), 2200);
      }

      function applyAppearance() {
        document.documentElement.setAttribute("data-theme", state.theme);
        document.documentElement.style.setProperty("--font-size", state.fontSize + "px");
        const labels = { light: "☀️ Claro", sepia: "📜 Sépia", dark: "🌙 Escuro" };
        $themeBtn.textContent = labels[state.theme] || "☀️ Claro";
      }

      function closeMobileSidebar() {
        $sidebar.classList.remove("open");
        $overlay.classList.remove("show");
      }

      function getLinkedThemes(kind, item) {
        if (kind === "gerais") return ALL_THEMES.filter((t) => t.cg.includes(item.num));
        if (kind === "ef") return ALL_THEMES.filter((t) => t.ceEf.includes(item.num));
        if (kind === "em") return ALL_THEMES.filter((t) => t.ceEm.includes(item.num));
        return ALL_THEMES.filter((t) => t.bncc.includes(item.code));
      }

      function resolveBnccTabForSkill(code) {
        if (!code) return "efFinais";
        if (code.startsWith("EM")) return "em";
        const m = code.match(/^EF0(\d)/);
        if (m && Number(m[1]) <= 5) return "efIniciais";
        return "efFinais";
      }

      function renderSidebar() {
        const q = state.search.trim().toLowerCase();
        const favCount = state.favorites.size;
        const totalBncc = BNCC.gerais.length + BNCC.ef.length + BNCC.em.length;

        let html = `
          <button type="button" class="nav-item ${state.view === "home" ? "active" : ""}" data-nav="home">
            <span>📖 Início & Mapa</span>
            <span class="nav-badge">${ALL_THEMES.length}</span>
          </button>
          <button type="button" class="nav-item ${state.view === "dialogue" ? "active" : ""}" data-nav="dialogue">
            <span>📚 Midiateca</span>
            <span class="nav-badge">6</span>
          </button>
          <button type="button" class="nav-item ${state.view === "bnccRef" ? "active" : ""}" data-nav="bnccRef">
            <span>📘 BNCC por Nível</span>
            <span class="nav-badge">290+23</span>
          </button>
          <button type="button" class="nav-item ${state.view === "palestrantes" ? "active" : ""}" data-nav="palestrantes">
            <span>🎤 Palestrantes</span>
            <span class="nav-badge">${(DATA.palestrantes || []).length}</span>
          </button>
          <button type="button" class="nav-item ${state.view === "atividades" ? "active" : ""}" data-nav="atividades">
            <span>📅 Quadro por Data</span>
            <span class="nav-badge">${(DATA.atividades || []).length}</span>
          </button>
          <button type="button" class="nav-item ${state.view === "gallery" ? "active" : ""}" data-nav="gallery">
            <span>📸 Galeria de Fotografias</span>
            <span class="nav-badge">${(DATA.gallery || []).length}</span>
          </button>

          <button type="button" class="nav-item ${state.view === "favorites" ? "active" : ""}" data-nav="favorites">
            <span>⭐ Favoritos</span>
            <span class="nav-badge">${favCount}</span>
          </button>
          <div class="nav-divider"></div>
        `;

        let addedDiscentesLabel = false;
        DATA.chapters.forEach((ch) => {
          const matchingThemes = q
            ? ch.themes.filter((t) => t.searchText.includes(q))
            : ch.themes;

          if (q && matchingThemes.length === 0) return;

          if (ch.isProfessor) {
            html += `<div class="sidebar-section-label">🎓 Formação Docente (Superior)</div>`;
          } else if (!addedDiscentesLabel) {
            addedDiscentesLabel = true;
            html += `<div class="sidebar-section-label">📚 Capítulos dos Discentes</div>`;
          }

          const isOpen = q ? true : state.openChapters.has(ch.num);
          const chLabel = ch.isProfessor ? "Formação Docente (P.1–P.5)" : `Cap. ${ch.num} — ${ch.title}`;
          html += `
            <div class="chapter-group ${isOpen ? "open" : ""}">
              <button type="button" class="chapter-toggle" data-toggle-ch="${ch.num}">
                <span class="chapter-chevron">▶</span>
                <span>${chLabel}</span>
              </button>
              <div class="chapter-children">
                <button type="button" class="theme-link ${state.view === "chapter" && state.chapterNum === ch.num ? "active" : ""}" data-open-ch="${ch.num}">
                  <span>${ch.isProfessor ? "Visão geral (Docente)" : "Visão geral do capítulo"}</span>
                </button>
                ${matchingThemes.map((t) => `
                  <button type="button" class="theme-link ${state.view === "theme" && state.themeId === t.id ? "active" : ""}" data-open-theme="${t.id}">
                    <span>${t.code} • ${t.title}</span>
                    ${state.favorites.has(t.id) ? '<span class="star-mini">⭐</span>' : ""}
                  </button>
                `).join("")}
              </div>
            </div>
          `;
        });

        $nav.innerHTML = html;
      }

      function renderHome() {
        $breadcrumb.textContent = "Início & Mapa Curricular • Arte e Educação Matemática";
        const profCh = DATA.chapters.find((c) => c.isProfessor);
        const studentChapters = DATA.chapters.filter((c) => !c.isProfessor);

        const q = state.bnccQuery.trim().toLowerCase();
        const matchesTheme = (t) => {
          const stageOk = state.stageFilter === "Todos" || t.stage.includes(state.stageFilter);
          const qOk = !q || t.searchText.includes(q);
          return stageOk && qOk;
        };

        const filteredAll = ALL_THEMES.filter(matchesTheme);
        const filteredProf = profCh ? profCh.themes.filter(matchesTheme) : [];
        const isFiltering = q.length > 0 || state.stageFilter !== "Todos";

        let mainContent = "";
        if (state.homeLayout === "table") {
          mainContent = `
            <div class="table-wrap">
              <table class="bncc-table">
                <thead>
                  <tr>
                    <th>Origem</th>
                    <th>Temática</th>
                    <th>Ano / Etapa</th>
                    <th>Duração</th>
                    <th>Habilidades BNCC</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredAll.length ? filteredAll.map((t) => `
                    <tr>
                      <td>${t.isProfessor ? '<span class="prof-badge">Formação</span>' : `<strong>Cap. ${t.chNum}</strong>`}</td>
                      <td>
                        <button type="button" class="table-link-btn" data-open-theme="${t.id}">Temática ${t.code} — ${t.title}</button>
                        <div style="font-size:0.78rem;color:var(--muted);margin-top:0.2rem;">${t.discentes}</div>
                      </td>
                      <td>${t.ano}</td>
                      <td>${t.aulas}</td>
                      <td>${t.bncc.length ? t.bncc.map((c) => `<button type="button" class="bncc-pill bncc-link-btn" data-open-bncc="habilidades" data-bncc-target="hab-${c}">${c}</button>`).join(" ") : '<span style="color:var(--muted);font-size:0.8rem;">Ver texto</span>'}</td>
                    </tr>
                  `).join("") : `
                    <tr><td colspan="5" style="text-align:center;color:var(--muted);padding:1.5rem;">Nenhuma temática encontrada com esse filtro.</td></tr>
                  `}
                </tbody>
              </table>
            </div>
          `;
        } else {
          const filteredChapters = studentChapters.map((ch) => ({
            ch,
            themes: ch.themes.filter(matchesTheme),
          })).filter((x) => x.themes.length > 0);

          mainContent = `
            ${filteredProf.length ? `
              <h2 class="section-heading">🎓 Formação Docente <span class="prof-badge">Ensino Superior → Educação Básica</span></h2>
              <div class="card-grid">
                ${filteredProf.map((t) => `
                  <article class="book-card" data-open-theme="${t.id}">
                    <div>
                      <div class="card-kicker">Temática ${t.code} • ${t.aulas}</div>
                      <h3>${t.title}</h3>
                      <p class="card-sub" style="margin-bottom:0.45rem;"><strong>${t.discentes}</strong></p>
                      <p class="card-sub">${t.summary}</p>
                    </div>
                    <div class="card-footer">
                      <span>${t.ano}</span>
                      <span>Abrir →</span>
                    </div>
                  </article>
                `).join("")}
              </div>
            ` : ""}

            ${filteredChapters.length ? `
              <h2 class="section-heading">📚 Capítulos dos Discentes</h2>
              <div class="card-grid">
                ${isFiltering
                  ? filteredChapters.flatMap(({ ch, themes }) => themes.map((t) => `
                    <article class="book-card" data-open-theme="${t.id}">
                      <div>
                        <div class="card-kicker">Cap. ${ch.num} • Temática ${t.code}</div>
                        <h3>${t.title}</h3>
                        <p class="card-sub">${t.ano} • ${t.aulas}</p>
                      </div>
                      <div class="card-footer">
                        <span>${t.bncc.slice(0, 2).map((c) => `<span class="bncc-pill">${c}</span>`).join(" ")}</span>
                        <span>Abrir →</span>
                      </div>
                    </article>
                  `)).join("")
                  : filteredChapters.map(({ ch }) => `
                    <article class="book-card" data-open-ch="${ch.num}">
                      <div>
                        <div class="card-kicker">Capítulo ${ch.num} • ${ch.themes.length} ${ch.themes.length === 1 ? "temática" : "temáticas"}</div>
                        <h3>${ch.title}</h3>
                        <p class="card-sub">${ch.discentes}</p>
                      </div>
                      <div class="card-footer">
                        <span>Abrir capítulo</span>
                        <span>→</span>
                      </div>
                    </article>
                  `).join("")}
              </div>
            ` : (!filteredProf.length ? `
              <div class="topic-section" style="text-align:center;padding:1.75rem;">
                <p style="color:var(--muted);">Nenhuma temática encontrada com esse filtro.</p>
              </div>
            ` : "")}
          `;
        }

        $main.innerHTML = `
          <section class="hero-card" style="padding:1.75rem 1.85rem;">
            <div class="hero-kicker">Universidade Estadual de Santa Cruz (UESC) • PROEX / GEREX</div>
            <h1>Arte e Educação Matemática: Coletânea de Temáticas Didáticas</h1>
            <p class="hero-desc">Livro interativo em HTML5 da disciplina <strong>Arte e Educação Matemática</strong> (docente <strong>Uriel José Castellanos Aguirre</strong>), reunindo oficinas de formação docente e sequências didáticas produzidas pelos discentes.</p>
            <div class="hero-stats" style="margin-top:1.15rem;padding-top:0.95rem;">
              <div class="stat-box"><strong>${ALL_THEMES.length}</strong><span>Temáticas Didáticas</span></div>
              <div class="stat-box"><strong>${studentChapters.length}</strong><span>Capítulos de Discentes</span></div>
              <div class="stat-box"><strong>23 + ${BNCC.habilidades.length}</strong><span>Comp. & Habilidades BNCC</span></div>
              <div class="stat-box"><strong>EF • EM • Sup.</strong><span>Etapas Contempladas</span></div>
            </div>
          </section>

          <div class="filter-toolbar-grid" aria-label="Mapa Curricular e Filtros">
            <div class="filter-row-top">
              <input type="search" id="home-search-input" value="${state.bnccQuery.replace(/"/g, "&quot;")}" placeholder="Filtrar por código BNCC (ex.: EF06MA18), conteúdo, artista ou autor...">
              <div class="filter-pills">
                <button type="button" class="pill-btn ${state.homeLayout === "cards" ? "active" : ""}" data-home-layout="cards">🗂️ Cards</button>
                <button type="button" class="pill-btn ${state.homeLayout === "table" ? "active" : ""}" data-home-layout="table">🧭 Tabela</button>
              </div>
            </div>
            <div class="filter-row-bottom">
              <div class="filter-pills">
                ${["Todos", "Ensino Superior", "Ensino Fundamental", "Ensino Médio"].map((st) => `
                  <button type="button" class="pill-btn ${state.stageFilter === st ? "active" : ""}" data-stage="${st}">${st}</button>
                `).join("")}
              </div>
              <span style="font-size:0.82rem;color:var(--muted);font-weight:600;">
                Exibindo <strong>${filteredAll.length}</strong> de ${ALL_THEMES.length} temáticas
              </span>
            </div>
          </div>

          ${mainContent}
          ${buildAtividadesSectionHtml(false)}
        `;

        const input = document.getElementById("home-search-input");
        if (input) {
          input.addEventListener("input", (e) => {
            state.bnccQuery = e.target.value;
            const pos = e.target.selectionStart;
            renderHome();
            const again = document.getElementById("home-search-input");
            if (again) { again.focus(); again.setSelectionRange(pos, pos); }
          });
        }
      }

      function buildStationsSvg() {
        return `
          <svg viewBox="0 0 960 540" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Infográfico: Passo a Passo da Ação na Escola e Metodologia de Rotação por Estações">
            <rect width="960" height="540" rx="14" fill="#fbf9f4"/>
            <line x1="472" y1="24" x2="472" y2="516" stroke="#0f4c5c" stroke-width="2.5"/>

            <!-- Left Header -->
            <rect x="28" y="20" width="416" height="66" rx="14" fill="#0f4c5c"/>
            <text x="236" y="49" text-anchor="middle" fill="#ffffff" font-size="22" font-weight="800" font-family="Inter,sans-serif">PASSO A PASSO</text>
            <text x="236" y="73" text-anchor="middle" fill="#d9f0ee" font-size="16" font-weight="600" font-family="Inter,sans-serif">da nossa ação na escola</text>

            <!-- Step 1 -->
            <rect x="34" y="102" width="406" height="72" rx="12" fill="#fef3c7" stroke="#f59e0b" stroke-width="1.5"/>
            <circle cx="58" cy="138" r="16" fill="#f59e0b"/>
            <text x="58" y="144" text-anchor="middle" fill="#fff" font-size="16" font-weight="800">1</text>
            <text x="86" y="126" fill="#0f4c5c" font-size="15" font-weight="800">Cartaz (narrativa)</text>
            <text x="86" y="145" fill="#374151" font-size="12">• Apresentar o capítulo do livro que foi lido.</text>
            <text x="86" y="162" fill="#374151" font-size="12">• Fazer uma narrativa abordando o que ele apresenta.</text>

            <!-- Step 2 -->
            <rect x="34" y="186" width="406" height="72" rx="12" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.5"/>
            <circle cx="58" cy="222" r="16" fill="#3b82f6"/>
            <text x="58" y="228" text-anchor="middle" fill="#fff" font-size="16" font-weight="800">2</text>
            <text x="86" y="210" fill="#0f4c5c" font-size="15" font-weight="800">Material + passo a passo</text>
            <text x="86" y="229" fill="#374151" font-size="12">• Apresentar o material/proposta elaborado do capítulo.</text>
            <text x="86" y="246" fill="#374151" font-size="12">• Explicar as orientações e o passo a passo da construção.</text>

            <!-- Step 3 -->
            <rect x="34" y="270" width="406" height="72" rx="12" fill="#ede9fe" stroke="#8b5cf6" stroke-width="1.5"/>
            <circle cx="58" cy="306" r="16" fill="#8b5cf6"/>
            <text x="58" y="312" text-anchor="middle" fill="#fff" font-size="16" font-weight="800">3</text>
            <text x="86" y="294" fill="#0f4c5c" font-size="15" font-weight="800">Atividade em grupo</text>
            <text x="86" y="313" fill="#374151" font-size="12">• Desenvolver a atividade proposta com os estudantes.</text>
            <text x="86" y="330" fill="#374151" font-size="12">• Organizar os alunos em grupos para a realização.</text>

            <!-- Step 4 -->
            <rect x="34" y="354" width="406" height="78" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="1.5"/>
            <circle cx="58" cy="393" r="16" fill="#10b981"/>
            <text x="58" y="399" text-anchor="middle" fill="#fff" font-size="16" font-weight="800">4</text>
            <text x="86" y="376" fill="#0f4c5c" font-size="15" font-weight="800">Atividade escrita — final</text>
            <text x="86" y="394" fill="#374151" font-size="12">• Pergunta principal para os alunos:</text>
            <rect x="86" y="401" width="322" height="23" rx="11" fill="#0f4c5c"/>
            <text x="247" y="417" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">Onde está a matemática nas construções?</text>

            <!-- Step 5 -->
            <rect x="34" y="444" width="406" height="72" rx="12" fill="#fee2e2" stroke="#ef4444" stroke-width="1.5"/>
            <circle cx="58" cy="480" r="16" fill="#ef4444"/>
            <text x="58" y="486" text-anchor="middle" fill="#fff" font-size="16" font-weight="800">5</text>
            <text x="86" y="468" fill="#0f4c5c" font-size="15" font-weight="800">Encerramento</text>
            <text x="86" y="487" fill="#374151" font-size="12">• Dialogar sobre o que foi vivenciado, retomando</text>
            <text x="86" y="504" fill="#374151" font-size="12">  ideias, impressões e aprendizados da atividade.</text>

            <!-- Right Header -->
            <rect x="498" y="20" width="434" height="66" rx="14" fill="#0f4c5c"/>
            <text x="715" y="48" text-anchor="middle" fill="#ffffff" font-size="19" font-weight="800">METODOLOGIA DE</text>
            <text x="715" y="72" text-anchor="middle" fill="#ffffff" font-size="20" font-weight="800">ROTAÇÃO POR ESTAÇÕES</text>

            <!-- Intro Pill -->
            <rect x="504" y="96" width="422" height="44" rx="10" fill="#e6f4f1" stroke="#99d5c9" stroke-width="1"/>
            <text x="715" y="114" text-anchor="middle" fill="#0f4c5c" font-size="12" font-weight="600">Os alunos serão divididos em 5 grupos (cada grupo = 1 estação).</text>
            <text x="715" y="131" text-anchor="middle" fill="#0f4c5c" font-size="12" font-weight="600">Em cada estação haverá 1 subgrupo de 5 ou 6 pessoas.</text>

            <!-- Central Circle -->
            <circle cx="715" cy="272" r="56" fill="#0f4c5c"/>
            <text x="715" y="253" text-anchor="middle" fill="#fff" font-size="13" font-weight="800">5 ESTAÇÕES</text>
            <text x="715" y="271" text-anchor="middle" fill="#fff" font-size="13" font-weight="800">5 GRUPOS</text>
            <text x="715" y="289" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">5 SUBGRUPOS</text>
            <text x="715" y="305" text-anchor="middle" fill="#d9f0ee" font-size="10.5">(5 OU 6 PESSOAS)</text>

            <!-- 5 Station Nodes -->
            <!-- Estação 1 (Top) -->
            <rect x="652" y="152" width="126" height="50" rx="22" fill="#fef3c7" stroke="#f59e0b" stroke-width="2.5"/>
            <text x="715" y="173" text-anchor="middle" fill="#92400e" font-size="12" font-weight="800">ATIVIDADE 1</text>
            <text x="715" y="191" text-anchor="middle" fill="#374151" font-size="12" font-weight="600">Estação 1</text>

            <!-- Estação 2 (Right) -->
            <rect x="794" y="216" width="126" height="50" rx="22" fill="#dbeafe" stroke="#3b82f6" stroke-width="2.5"/>
            <text x="857" y="237" text-anchor="middle" fill="#1e40af" font-size="12" font-weight="800">ATIVIDADE 2</text>
            <text x="857" y="255" text-anchor="middle" fill="#374151" font-size="12" font-weight="600">Estação 2</text>

            <!-- Estação 3 (Bottom-Right) -->
            <rect x="762" y="328" width="126" height="50" rx="22" fill="#d1fae5" stroke="#10b981" stroke-width="2.5"/>
            <text x="825" y="349" text-anchor="middle" fill="#065f46" font-size="12" font-weight="800">ATIVIDADE 3</text>
            <text x="825" y="367" text-anchor="middle" fill="#374151" font-size="12" font-weight="600">Estação 3</text>

            <!-- Estação 4 (Bottom-Left) -->
            <rect x="542" y="328" width="126" height="50" rx="22" fill="#ede9fe" stroke="#8b5cf6" stroke-width="2.5"/>
            <text x="605" y="349" text-anchor="middle" fill="#5b21b6" font-size="12" font-weight="800">ATIVIDADE 4</text>
            <text x="605" y="367" text-anchor="middle" fill="#374151" font-size="12" font-weight="600">Estação 4</text>

            <!-- Estação 5 (Left) -->
            <rect x="510" y="216" width="126" height="50" rx="22" fill="#fee2e2" stroke="#ef4444" stroke-width="2.5"/>
            <text x="573" y="237" text-anchor="middle" fill="#991b1b" font-size="12" font-weight="800">ATIVIDADE 5</text>
            <text x="573" y="255" text-anchor="middle" fill="#374151" font-size="12" font-weight="600">Estação 5</text>

            <!-- Rotation Arrows -->
            <path d="M 784 182 Q 824 190 838 210" fill="none" stroke="#0f4c5c" stroke-width="2.5" marker-end="url(#arrow)"/>
            <path d="M 862 272 Q 860 304 844 322" fill="none" stroke="#0f4c5c" stroke-width="2.5" marker-end="url(#arrow)"/>
            <path d="M 754 358 Q 715 372 676 358" fill="none" stroke="#0f4c5c" stroke-width="2.5" marker-end="url(#arrow)"/>
            <path d="M 586 322 Q 568 302 568 272" fill="none" stroke="#0f4c5c" stroke-width="2.5" marker-end="url(#arrow)"/>
            <path d="M 594 210 Q 612 188 646 182" fill="none" stroke="#0f4c5c" stroke-width="2.5" marker-end="url(#arrow)"/>
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#0f4c5c"/>
              </marker>
            </defs>

            <!-- School Stats Box -->
            <rect x="504" y="398" width="422" height="58" rx="10" fill="#ffffff" stroke="#0f4c5c" stroke-width="1.2"/>
            <text x="574" y="421" text-anchor="middle" fill="#0f4c5c" font-size="11.5" font-weight="600">Total de alunos:</text>
            <text x="574" y="443" text-anchor="middle" fill="#0f4c5c" font-size="19" font-weight="800">105</text>
            <line x1="644" y1="408" x2="644" y2="446" stroke="#cbd5e1"/>
            <text x="715" y="421" text-anchor="middle" fill="#0f4c5c" font-size="11.5" font-weight="600">Grupos:</text>
            <text x="715" y="441" text-anchor="middle" fill="#0f4c5c" font-size="13.5" font-weight="800">5 grupos (21 alunos)</text>
            <line x1="786" y1="408" x2="786" y2="446" stroke="#cbd5e1"/>
            <text x="856" y="421" text-anchor="middle" fill="#0f4c5c" font-size="11.5" font-weight="600">Subgrupos:</text>
            <text x="856" y="441" text-anchor="middle" fill="#0f4c5c" font-size="13.5" font-weight="800">5 ou 6 alunos</text>

            <!-- Bottom Banner -->
            <rect x="504" y="468" width="422" height="48" rx="12" fill="#0f4c5c"/>
            <text x="715" y="489" text-anchor="middle" fill="#ffffff" font-size="13" font-weight="700">Juntos, vamos descobrir: onde nas construções de arte,</text>
            <text x="715" y="507" text-anchor="middle" fill="#fef3c7" font-size="13" font-weight="800">vocês perceberam a Matemática?</text>
          </svg>
        `;
      }

      function buildGallerySectionHtml(standalone) {
        const items = DATA.gallery || [];
        const counts = {
          all: items.length,
          docente: items.filter((g) => g.category === "docente").length,
          cap14: items.filter((g) => g.category === "cap14").length,
          cap67: items.filter((g) => g.category === "cap67").length,
          turma: items.filter((g) => g.category === "turma").length,
        };
        const filtered = state.galleryFilter === "all"
          ? items
          : items.filter((g) => g.category === state.galleryFilter);

        const filters = [
          ["all", `Todas (${counts.all})`],
          ["docente", `🎓 Formação Docente (${counts.docente})`],
          ["cap14", `📚 Capítulos 1–4 (${counts.cap14})`],
          ["cap67", `📚 Capítulos 6–7 (${counts.cap67})`],
          ["turma", `🏫 Registros da Turma (${counts.turma})`],
        ];

        return `
          ${standalone ? `
            <div class="ficha-card">
              <div class="ficha-kicker">Acervo Visual da Disciplina • 2026-2 (UESC)</div>
              <h1 class="ficha-title" style="margin-top:0.2rem;">📸 Galeria de Fotografias</h1>
              <p style="margin:0.45rem 0 0;color:var(--muted);">Acervo fotográfico das produções didáticas dos capítulos, fotografias de <em>Geometria e Luz</em>, protótipos de <em>Pop-Up</em>, poemas ilustrados e registros de sala de aula. Clique em qualquer imagem para ampliar.</p>
            </div>
          ` : `
            <div class="ficha-card">
              <div class="ficha-kicker">Acervo Visual • 2026-2 (UESC)</div>
              <h2 class="ficha-title" style="font-size:1.35rem;">📸 Galeria de Fotografias da Disciplina</h2>
              <p style="margin:0.45rem 0 0;color:var(--muted);">Explore todas as ${counts.all} fotografias organizadas por bloco temático. Clique em qualquer foto para abrir em tela cheia ou saltar diretamente para a temática correspondente.</p>
            </div>
          `}
          <div class="gallery-filter-bar" role="group" aria-label="Filtrar fotografias">
            ${filters.map(([k, lbl]) => `
              <button type="button" class="gallery-filter-btn ${state.galleryFilter === k ? "active" : ""}" data-gallery-filter="${k}">${lbl}</button>
            `).join("")}
          </div>
          <div class="gallery-grid">
            ${filtered.map((g) => `
              <figure class="photo-card" data-lightbox-idx="${g.idx}" tabindex="0" role="button" aria-label="Ampliar fotografia">
                <div class="photo-thumb-wrap"><img src="${g.src}" alt="${g.caption.replace(/"/g, "&quot;")}" loading="lazy"></div>
                <figcaption>
                  <span>${g.caption}</span>
                  <div class="photo-card-meta">
                    <span class="photo-badge">${g.themeCode}</span>
                    ${g.themeId ? `<button type="button" class="photo-open-theme" data-open-theme="${g.themeId}">Abrir Temática →</button>` : ""}
                  </div>
                </figcaption>
              </figure>
            `).join("")}
          </div>
        `;
      }

      
      function buildAtividadesSectionHtml(standalone) {
        const items = DATA.atividades || [];
        const tipos = ["all", "Seminário", "Palestra", "Oficina / Palestra", "Laboratório", "Aula / Oficina", "Extensão", "Planejamento", "Publicação"];
        const existingTipos = tipos.filter((t) => t === "all" || items.some((a) => a.tipo === t));
        const filtered = state.activityFilter === "all"
          ? items
          : items.filter((a) => a.tipo === state.activityFilter);

        return `
          ${standalone ? `
            <div class="ficha-card">
              <div class="ficha-kicker">Cronograma Consolidado • Arte e Educação Matemática (2026-2 • UESC)</div>
              <h1 class="ficha-title" style="margin-top:0.2rem;">📅 Quadro Final de Atividades por Data</h1>
              <p style="margin:0.45rem 0 0;color:var(--muted);">Síntese cronológica de todas as aulas, laboratórios, seminários, palestras convidadas e ações de extensão desenvolvidas ao longo do semestre letivo 2026-2.</p>
            </div>
          ` : `
            <div class="final-schedule-block">
              <div class="ficha-card">
                <div class="ficha-kicker">Quadro Final • Cronograma Geral (2026-2)</div>
                <h2 class="ficha-title" style="font-size:1.3rem;">📅 Quadro de Atividades Desenvolvidas por Data</h2>
                <p style="margin:0.4rem 0 0;color:var(--muted);">Todas as ${items.length} ações registradas na disciplina — aulas presenciais, laboratórios, seminários, palestras e extensão na rede pública e na IX FEMATESC.</p>
              </div>
          `}
          <div class="gallery-filter-bar" role="group" aria-label="Filtrar atividades por tipo">
            ${existingTipos.map((t) => {
              const cnt = t === "all" ? items.length : items.filter((a) => a.tipo === t).length;
              const lbl = t === "all" ? `Todas (${cnt})` : `${t} (${cnt})`;
              return `<button type="button" class="gallery-filter-btn ${state.activityFilter === t ? "active" : ""}" data-activity-filter="${t}">${lbl}</button>`;
            }).join("")}
          </div>
          <div class="table-wrap" style="margin-top:0.85rem;">
            <table class="bncc-table">
              <thead>
                <tr>
                  <th style="min-width:105px;">Data</th>
                  <th style="min-width:110px;">Tipo</th>
                  <th>Atividade Desenvolvida</th>
                  <th>Palestrantes / Responsáveis</th>
                  <th>Local / Plataforma</th>
                  <th style="min-width:130px;">Vínculo</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map((a) => `
                  <tr>
                    <td>
                      <strong>${a.data}</strong>
                      <div style="font-size:0.78rem;color:var(--muted);">${a.horario}</div>
                    </td>
                    <td><span class="activity-badge tipo-${a.tipo.split(" ")[0]}">${a.tipo}</span></td>
                    <td><strong>${a.atividade}</strong></td>
                    <td style="font-size:0.86rem;">${a.responsaveis}</td>
                    <td style="font-size:0.84rem;color:var(--muted);">${a.local}</td>
                    <td>
                      ${a.themeId
                        ? `<button type="button" class="tct-chip-btn" data-open-theme="${a.themeId}">${a.vinculoLabel}</button>`
                        : `<button type="button" class="tct-chip-btn" data-nav="${a.vinculoNav || "palestrantes"}">${a.vinculoLabel}</button>`}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
          ${standalone ? "" : "</div>"}
        `;
      }

      function renderAtividades() {
        $breadcrumb.textContent = "Quadro Final de Atividades por Data";
        $main.innerHTML = buildAtividadesSectionHtml(true);
      }

      function openSpeakerLightbox(idx) {
        const items = DATA.palestrantes || [];
        if (!items.length || idx < 0 || idx >= items.length) return;
        state.lightboxIdx = -1;
        const p = items[idx];
        const modal = document.getElementById("photo-lightbox");
        const img = document.getElementById("lb-img");
        const cap = document.getElementById("lb-caption");
        const cnt = document.getElementById("lb-counter");
        const btn = document.getElementById("lb-open-theme");
        img.src = p.image;
        img.alt = p.titulo;
        cap.textContent = `${p.titulo} — ${p.palestrantes}`;
        cnt.textContent = `Card ${idx + 1} de ${items.length} • ${p.data} (${p.horario}) • ${p.local}`;
        if (p.themeId) {
          btn.style.display = "inline-flex";
          btn.setAttribute("data-open-theme", p.themeId);
        } else {
          btn.style.display = "none";
          btn.removeAttribute("data-open-theme");
        }
        modal.classList.add("open");
      }

      function renderPalestrantes() {
        $breadcrumb.textContent = "Palestrantes & Ações de Extensão";
        const items = DATA.palestrantes || [];
        const semCount = items.filter((p) => p.categoria === "seminario").length;
        const extCount = items.filter((p) => p.categoria === "extensao").length;
        const filtered = state.speakerFilter === "all"
          ? items
          : items.filter((p) => p.categoria === state.speakerFilter);

        $main.innerHTML = `
          <div class="ficha-card">
            <div class="ficha-kicker">Seminários, Palestras & Ações de Extensão • 2026-2 (UESC)</div>
            <h1 class="ficha-title" style="margin-top:0.2rem;">🎤 Palestrantes e Ações Formativas</h1>
            <p style="margin:0.45rem 0 0;color:var(--muted);">Cards oficiais de divulgação dos seminários, palestras convidadas, laboratórios e participações em eventos de extensão vinculados à turma 2026-2. Clique em qualquer cartaz para ampliar.</p>
          </div>

          <div class="gallery-filter-bar" role="group" aria-label="Filtrar palestrantes">
            <button type="button" class="gallery-filter-btn ${state.speakerFilter === "all" ? "active" : ""}" data-speaker-filter="all">Todos (${items.length})</button>
            <button type="button" class="gallery-filter-btn ${state.speakerFilter === "seminario" ? "active" : ""}" data-speaker-filter="seminario">🎤 Seminários & Palestras (${semCount})</button>
            <button type="button" class="gallery-filter-btn ${state.speakerFilter === "extensao" ? "active" : ""}" data-speaker-filter="extensao">🏛️ Laboratórios & Extensão (${extCount})</button>
          </div>

          <div class="speakers-grid">
            ${filtered.map((p) => {
              const globalIdx = items.indexOf(p);
              return `
                <article class="speaker-card">
                  <div class="speaker-poster-wrap" data-open-speaker="${globalIdx}" title="Clique para ampliar o cartaz">
                    <img src="${p.image}" alt="${p.titulo}" loading="lazy" />
                    <span class="speaker-type-badge">${p.tipo}</span>
                    <span class="speaker-date-badge">${p.data}</span>
                  </div>
                  <div class="speaker-body">
                    <h2 class="speaker-title">${p.titulo}</h2>
                    <p class="speaker-sub">${p.subtitulo}</p>
                    <div class="speaker-meta">
                      <div><strong>👤 Palestrante(s):</strong> ${p.palestrantes}</div>
                      <div><strong>🏛️ Instituição:</strong> ${p.instituicao}</div>
                      <div><strong>🕒 Horário:</strong> ${p.horario}</div>
                      <div><strong>📍 Local:</strong> ${p.local}</div>
                      <div><strong>🤝 Mediação:</strong> ${p.mediadores}</div>
                    </div>
                    <div class="speaker-actions">
                      <button type="button" class="tct-chip-btn" data-open-speaker="${globalIdx}">🔍 Ampliar cartaz</button>
                      ${p.themeId ? `<button type="button" class="tct-chip-btn" data-open-theme="${p.themeId}">📖 Abrir temática</button>` : ""}
                      ${p.link ? `<a class="tct-chip-btn" href="${p.link}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">🔗 Sala RNP</a>` : ""}
                    </div>
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        `;
      }

      function renderGallery() {
        $breadcrumb.textContent = "Galeria de Fotografias";
        $main.innerHTML = buildGallerySectionHtml(true);
      }

      function openLightbox(idx) {
        const items = DATA.gallery || [];
        if (!items.length || idx < 0 || idx >= items.length) return;
        state.lightboxIdx = idx;
        const g = items[idx];
        const modal = document.getElementById("photo-lightbox");
        const img = document.getElementById("lb-img");
        const cap = document.getElementById("lb-caption");
        const cnt = document.getElementById("lb-counter");
        const btn = document.getElementById("lb-open-theme");
        img.src = g.src;
        img.alt = g.caption;
        cap.textContent = g.caption;
        cnt.textContent = `Foto ${idx + 1} de ${items.length} • ${g.themeCode} — ${g.themeTitle}`;
        if (g.themeId) {
          btn.style.display = "inline-flex";
          btn.setAttribute("data-open-theme", g.themeId);
        } else {
          btn.style.display = "none";
          btn.removeAttribute("data-open-theme");
        }
        modal.classList.add("open");
      }

      function closeLightbox() {
        const modal = document.getElementById("photo-lightbox");
        if (modal) modal.classList.remove("open");
        state.lightboxIdx = -1;
      }

      function renderDialogue() {
        const tabLabels = {
          estacoes: "Rotação por Estações na Escola",
          todaMat: "Compromisso Nacional Toda Matemática (MEC)",
          pensamento: "Ecossistema do Pensamento Matemático",
          livros: "Livros",
          fotos: "Galeria de Fotografias",
          tctMec: "Temas Contemporâneos Transversais (MEC)",
        };
        $breadcrumb.textContent = `Midiateca › ${tabLabels[state.dialogueTab]}`;

        let bodyHtml = "";

        if (state.dialogueTab === "estacoes") {
          const est = DIALOGUE.estacoes;
          const subgroups = ["Subgrupo A", "Subgrupo B", "Subgrupo C", "Subgrupo D", "Subgrupo E"];
          const subColors = ["#1e3a5f", "#c85a32", "#2b6b59", "#7c3aed", "#d97706"];
          const basicThemes = ALL_THEMES.filter((t) => !t.isProfessor);
          const efThemes = basicThemes.filter((t) => t.stage.includes("Ensino Fundamental"));
          const emThemes = basicThemes.filter((t) => t.stage.includes("Ensino Médio"));

          const buildOptionsHtml = (selectedId) => `
            <optgroup label="📐 Ensino Fundamental">
              ${efThemes.map((t) => `<option value="${t.id}" ${t.id === selectedId ? "selected" : ""}>${t.code} • ${t.title} (${t.ano})</option>`).join("")}
            </optgroup>
            <optgroup label="🎓 Ensino Médio">
              ${emThemes.map((t) => `<option value="${t.id}" ${t.id === selectedId ? "selected" : ""}>${t.code} • ${t.title} (${t.ano})</option>`).join("")}
            </optgroup>
          `;

          bodyHtml = `
            <div class="ficha-card">
              <div class="ficha-kicker">Metodologia Ativa • Educação Básica (Fundamental e Médio)</div>
              <h2 class="ficha-title" style="font-size:1.35rem;">Dinâmica em Formato de Rotação por Estações</h2>
              <p style="margin:0.55rem 0 0;color:var(--muted);">As <strong>19 temáticas da Educação Básica (Ensino Fundamental e Ensino Médio)</strong> desta coletânea são as atividades desenvolvidas nas estações. O infográfico abaixo é <em>ilustrativo da organização espacial e logística</em> (5 estações, 5 grupos e 5 subgrupos), e logo em seguida você pode montar e simular a rotação escolhendo exatamente quais temáticas vão em cada estação.</p>
            </div>

            <div class="infographic-frame">
              ${state.customStationImg
                ? `<img src="${state.customStationImg}" alt="Infográfico ilustrativo: Passo a Passo da Ação na Escola e Metodologia de Rotação por Estações">`
                : buildStationsSvg()}
              <div class="infographic-toolbar">
                <span><strong>Infográfico ilustrativo da dinâmica:</strong> Passo a Passo da Ação na Escola &amp; Rotação por Estações (105 alunos • 5 grupos • 5 estações).</span>
                <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                  <label class="upload-label" for="station-img-upload">📷 Carregar imagem original (JPEG/PNG)<input type="file" id="station-img-upload" accept="image/*" style="display:none;"></label>
                  ${state.customStationImg ? '<button type="button" class="ctrl-btn" id="station-img-reset">Voltar ao diagrama</button>' : ""}
                </div>
              </div>
            </div>

            <h3 class="section-heading">🪜 Passo a Passo da Ação em Cada Estação</h3>
            <div class="card-grid">
              ${est.passos.map((p) => `
                <article class="topic-section" style="margin-bottom:0;border-left:4px solid ${p.color};">
                  <div class="topic-header">
                    <span class="topic-num" style="background:${p.bg};color:${p.color};">${p.num}</span>
                    <h2>${p.title}</h2>
                  </div>
                  <ul class="styled-list" style="margin-bottom:0;">
                    ${p.items.map((it) => `<li>${it}</li>`).join("")}
                  </ul>
                </article>
              `).join("")}
            </div>

            <div class="sim-box">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:0.75rem;">
                <div>
                  <div class="card-kicker" style="margin:0;">Montador &amp; Simulador • Rodada ${state.stationRound} de 5</div>
                  <h3 style="margin:0.15rem 0 0.25rem;color:var(--primary);">Selecione as 5 Temáticas da Educação Básica para as Estações</h3>
                </div>
                <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                  <button type="button" class="ctrl-btn" id="sim-prev">← Rodada anterior</button>
                  <button type="button" class="ctrl-btn active-ctrl" id="sim-next">Próxima rodada →</button>
                </div>
              </div>

              <div class="filter-pills" style="margin:0.75rem 0 0.9rem;">
                <span style="font-size:0.76rem;font-weight:700;color:var(--muted);text-transform:uppercase;align-self:center;margin-right:0.2rem;">Circuitos prontos:</span>
                <button type="button" class="pill-btn ${state.stationPreset === "ef" ? "active" : ""}" data-station-preset="ef">📐 Ensino Fundamental</button>
                <button type="button" class="pill-btn ${state.stationPreset === "em" ? "active" : ""}" data-station-preset="em">🎓 Ensino Médio</button>
                <button type="button" class="pill-btn ${state.stationPreset === "misto" ? "active" : ""}" data-station-preset="misto">🌈 Misto (EF + EM)</button>
              </div>

              <div class="sim-grid">
                ${est.stations.map((st, idx) => {
                  const sgIdx = (idx - (state.stationRound - 1) + 5) % 5;
                  const chosenId = state.stationThemes[idx] || basicThemes[idx].id;
                  const chosen = basicThemes.find((x) => x.id === chosenId) || basicThemes[idx];
                  return `
                    <div class="sim-station" style="border-top-color:${st.color};">
                      <div style="font-size:0.75rem;font-weight:800;color:var(--muted);text-transform:uppercase;">${st.name}</div>
                      <div style="font-size:0.84rem;font-weight:800;color:var(--primary);margin-top:0.2rem;line-height:1.3;">${chosen.code} • ${chosen.title}</div>
                      <div style="font-size:0.74rem;color:var(--muted);margin-top:0.15rem;">${chosen.ano}</div>
                      <span class="sim-subgroup" style="background:${subColors[sgIdx]};">${subgroups[sgIdx]} (5–6 alunos)</span>
                      <select data-station-idx="${idx}" aria-label="Escolher temática da ${st.name}">
                        ${buildOptionsHtml(chosen.id)}
                      </select>
                      <button type="button" class="sim-station-open" data-open-theme="${chosen.id}">Abrir temática →</button>
                    </div>
                  `;
                }).join("")}
              </div>

              <p style="margin:0.35rem 0 0;font-size:0.83rem;color:var(--muted);">Ao final das 5 rodadas, todos os <strong>105 estudantes</strong> (divididos em 5 grupos de 21 alunos e subgrupos de 5 ou 6) vivenciam integralmente as 5 temáticas escolhidas.</p>
            </div>

          `;
        } else if (state.dialogueTab === "todaMat") {
          const tm = DIALOGUE.todaMat;
          bodyHtml = `
            <div class="ficha-card">
              <div class="ficha-kicker">Política Pública • Material Fundamental das Temáticas</div>
              <h2 class="ficha-title" style="font-size:1.35rem;">${tm.title}</h2>
              <p style="margin:0.45rem 0 0;font-weight:600;color:var(--primary);">${tm.subtitle}</p>
              <p style="margin:0.55rem 0 0;color:var(--muted);">${tm.summary}</p>
            </div>

            <h3 class="section-heading">🏛️ Os 5 Eixos de Atuação do Compromisso</h3>
            <div class="card-grid">
              ${tm.eixos.map((ex) => `
                <article class="topic-section" style="margin-bottom:0;border-left:4px solid var(--primary);">
                  <div class="topic-header">
                    <span class="topic-num">${ex.num}</span>
                    <h2>${ex.title}</h2>
                  </div>
                  <p style="margin:0;font-size:0.9rem;">${ex.desc}</p>
                </article>
              `).join("")}
            </div>

            <h3 class="section-heading">🔗 Documentos Oficiais para Consulta</h3>
            <div class="card-grid">
              ${tm.links.map((lk) => `
                <a href="${lk.url}" target="_blank" rel="noopener noreferrer" class="book-card" style="text-decoration:none;color:inherit;">
                  <div>
                    <div class="card-kicker">Documento Oficial ↗</div>
                    <h3>${lk.label}</h3>
                    <p class="card-sub">${lk.desc}</p>
                  </div>
                  <div class="card-footer">
                    <span>Abrir link externo</span>
                    <span>↗</span>
                  </div>
                </a>
              `).join("")}
            </div>

            <div class="topic-section accent-bncc" style="margin-top:1.25rem;">
              <div class="topic-header">
                <span class="topic-num">★</span>
                <h2>Articulação com esta Coletânea</h2>
              </div>
              <p>O <strong>Compromisso Nacional Toda Matemática</strong> fundamenta a intencionalidade pedagógica das 22 temáticas deste livro ao articular a formação inicial na Licenciatura (Art. 17 do Decreto nº 12.641/2025) à produção de práticas pedagógicas interdisciplinares, equitativas e alinhadas à BNCC para o Ensino Fundamental e o Ensino Médio.</p>
            </div>
          `;
        } else if (state.dialogueTab === "livros") {
          const lb = LIVRO_BASE;
          bodyHtml = `
            <section class="ficha-card">
              <div class="ficha-kicker">Livro-Base da Disciplina • ${lb.collection}</div>
              <h2 class="ficha-title" style="font-size:1.35rem;">📚 ${lb.title} — ${lb.author}</h2>
              <p style="margin:0.55rem 0 0;color:var(--muted);">${lb.overview}</p>
              <div class="ficha-meta">
                <div class="ficha-meta-item"><strong>Autor</strong>${lb.author}</div>
                <div class="ficha-meta-item"><strong>Editora &amp; Ano</strong>${lb.publisher} • ${lb.year}</div>
                <div class="ficha-meta-item"><strong>Coordenação &amp; Prefácio</strong>${lb.coordinator} • Prefácio: ${lb.preface}</div>
                <div class="ficha-meta-item"><strong>ISBN</strong><code>${lb.isbn}</code></div>
              </div>
            </section>

            <div class="topic-section accent-objetivo">
              <div class="topic-header">
                <span class="topic-num">§</span>
                <h2>Referência Bibliográfica (ABNT)</h2>
              </div>
              <p style="margin:0;font-family:Georgia,serif;font-size:0.94rem;">${lb.abnt}</p>
            </div>

            <h3 class="section-heading">📖 Panorama Geral dos Capítulos &amp; Vínculos com a Coletânea</h3>
            <p style="color:var(--muted);margin-top:-0.4rem;font-size:0.88rem;">Cada capítulo do livro de Dirceu Zaleski Filho fundamentou os seminários e as temáticas didáticas produzidas pelos grupos da disciplina.</p>

            <div class="card-grid">
              ${lb.chapters.map((c) => `
                <article class="topic-section" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;border-left:4px solid var(--primary);">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;margin-bottom:0.35rem;">
                      <span class="card-kicker" style="margin:0;">${c.num}</span>
                      <span style="font-size:0.75rem;color:var(--muted);font-weight:600;">${c.pages}</span>
                    </div>
                    <h3 style="margin:0 0 0.45rem;color:var(--primary);font-size:1.02rem;">${c.title}</h3>
                    <p style="font-size:0.87rem;color:var(--text);margin:0 0 0.65rem;">${c.summary}</p>
                    <div style="margin-bottom:0.75rem;">
                      ${c.keywords.map((k) => `<span class="kw-pill">${k}</span>`).join("")}
                    </div>
                  </div>
                  <div style="padding-top:0.6rem;border-top:1px dashed var(--border);">
                    ${c.linkedChapter
                      ? `<button type="button" class="theme-chip" data-open-ch="${c.linkedChapter}">Ver Capítulo ${c.linkedChapter} dos Discentes →</button>`
                      : '<span style="font-size:0.79rem;color:var(--muted);">Fundamentação geral da disciplina</span>'}
                  </div>
                </article>
              `).join("")}
            </div>
          `;
        } else {
          const pm = DIALOGUE.pensamento;
          bodyHtml = `
            <div class="ficha-card">
              <div class="ficha-top">
                <div>
                  <div class="ficha-kicker">Fundamentação Teórica • Consulta da Disciplina</div>
                  <h2 class="ficha-title" style="font-size:1.3rem;">${pm.articleTitle}</h2>
                </div>
                <span class="status-pill">✨ ${pm.status}</span>
              </div>
              <div class="ficha-meta">
                <div class="ficha-meta-item"><strong>Autor</strong>${pm.author} (ORCID: ${pm.orcid})</div>
                <div class="ficha-meta-item"><strong>Vínculo Institucional</strong>${pm.affiliations}</div>
                <div class="ficha-meta-item"><strong>Periódico</strong>${pm.journal}</div>
              </div>
              <p style="margin:0.95rem 0 0;font-size:0.92rem;">${pm.summary}</p>
            </div>

            <h3 class="section-heading">🌱 As 5 Dimensões Interpretativas do Ecossistema</h3>
            <p style="color:var(--muted);margin-top:-0.4rem;font-size:0.88rem;">Identificadas via Método Indiciário (Ginzburg) e Classificação Hierárquica Descendente (CHD — IRaMuTeQ) em 27 propostas de aula dos Círculos de Diálogos Histórico-Formativos (ECEM), vinculadas abaixo às temáticas deste livro:</p>

            ${pm.dimensions.map((d) => {
              const relThemes = d.relatedThemes.map((id) => ALL_THEMES.find((x) => x.id === id)).filter(Boolean);
              return `
                <article class="bncc-ref-card" style="border-left-color:${d.color};">
                  <div class="bncc-ref-top">
                    <div class="bncc-ref-title">
                      <span class="topic-num" style="background:${d.color};color:#fff;">${d.num}</span>
                      <h3>${d.name} <span style="font-weight:500;color:var(--muted);">— ${d.subtitle}</span></h3>
                    </div>
                    <span class="bncc-count-badge">${d.classe}</span>
                  </div>
                  <div class="dim-bar-track" title="Participação lexical no corpus: ${d.pct}%">
                    <div class="dim-bar-fill" style="width:${Math.min(100, d.pct * 3.5)}%;background:${d.color};"></div>
                  </div>
                  <p class="bncc-ref-text">${d.desc}</p>
                  <div style="margin-bottom:0.75rem;">
                    <span class="bncc-linked-label">Vocabulário-chave (CHD):</span>
                    ${d.keywords.map((k) => `<span class="kw-pill">${k}</span>`).join("")}
                  </div>
                  <div class="bncc-linked-row">
                    <span class="bncc-linked-label">Temáticas relacionadas neste livro:</span>
                    ${relThemes.map((t) => `<button type="button" class="theme-chip" data-open-theme="${t.id}">${t.code} • ${t.title} →</button>`).join("")}
                  </div>
                </article>
              `;
            }).join("")}

            <div class="bncc-source-box">
              <strong>Como citar (em publicação):</strong> AGUIRRE, Uriel José Castellanos. Ecossistema do pensamento matemático: Contribuições desde as Práticas Pedagógicas de Professores em Formação. <em>Com a Palavra, o Professor</em>, Vitória da Conquista (BA), aceito para publicação.
            </div>
          `;
        }

        if (state.dialogueTab === "fotos") {
          bodyHtml = buildGallerySectionHtml(false);
        } else if (state.dialogueTab === "tctMec") {
          const tct = DIALOGUE.tctMec;
          bodyHtml = `
            <div class="ficha-card">
              <div class="ficha-kicker">Política Curricular • BNCC / Secretaria de Educação Básica (MEC)</div>
              <h2 class="ficha-title" style="font-size:1.35rem;">🌐 ${tct.title}</h2>
              <p style="margin:0.35rem 0 0;color:var(--muted);">${tct.subtitle}</p>
              <p style="margin:0.75rem 0 0;">${tct.summary}</p>
              <div style="margin-top:0.9rem;display:flex;flex-wrap:wrap;gap:0.65rem;align-items:center;">
                <a href="${tct.url}" target="_blank" rel="noopener noreferrer" class="btn-primary" style="text-decoration:none;display:inline-flex;align-items:center;gap:0.4rem;padding:0.55rem 1rem;border-radius:10px;background:var(--primary);color:#fff;font-weight:600;">📄 Abrir Guia Prático em PDF (MEC)</a>
              </div>
              <div style="margin-top:0.85rem;padding:0.75rem 0.9rem;background:var(--surface-alt);border-radius:10px;font-size:0.86rem;color:var(--muted);">
                <strong>Referência (ABNT):</strong> ${tct.abnt}
              </div>
            </div>

            <div class="ficha-card" style="margin-top:1rem;">
              <div class="ficha-kicker">Abordagem Pedagógica • Modelos 1 a 9 do Guia Prático</div>
              <h3 style="margin:0.2rem 0 0.75rem;color:var(--primary);">Níveis de Integração Curricular dos TCTs</h3>
              <div class="tct-grid">
                ${tct.niveis.map((n) => `
                  <div class="tct-card">
                    <h3>${n.nivel}</h3>
                    <div style="font-size:0.78rem;font-weight:700;color:var(--accent,#c85a32);">${n.modelos}</div>
                    <p style="margin:0;font-size:0.88rem;line-height:1.5;">${n.descricao}</p>
                  </div>
                `).join("")}
              </div>
            </div>

            <div class="ficha-card" style="margin-top:1rem;">
              <div class="ficha-kicker">Articulação Direta com a Coletânea • 6 Macroáreas × 24 Temáticas</div>
              <h3 style="margin:0.2rem 0 0.35rem;color:var(--primary);">Relação dos Temas Contemporâneos Transversais com as Temáticas do Livro</h3>
              <p style="margin:0 0 0.8rem;color:var(--muted);font-size:0.9rem;">Clique em qualquer temática abaixo para abrir a proposta didática completa e verificar como a Arte e a Educação Matemática concretizam os TCTs na escola.</p>
              <div class="tct-grid">
                ${tct.macroareas.map((m) => `
                  <article class="tct-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
                      <h3>${m.nome}</h3>
                      <span class="activity-badge">${m.nivelSugerido}</span>
                    </div>
                    <div style="font-size:0.82rem;color:var(--muted);"><strong>TCTs:</strong> ${m.tcts}</div>
                    <p style="margin:0.2rem 0 0;font-size:0.87rem;line-height:1.48;">${m.articulacao}</p>
                    <div class="tct-theme-chips">
                      ${m.themes.map((th) => `<button type="button" class="tct-chip-btn" data-open-theme="${th.id}">${th.label}</button>`).join("")}
                    </div>
                  </article>
                `).join("")}
              </div>
            </div>
          `;
        }

        $main.innerHTML = `
          <h1 style="color:var(--primary);margin-top:0;">📚 Midiateca da Disciplina</h1>
          <p style="color:var(--muted);margin-top:-0.35rem;">Referenciais metodológicos, políticas públicas e fundamentação teórica que orientam o trabalho com Arte e Educação Matemática.</p>

          <div class="mode-tabs" role="tablist" aria-label="Seções do Material de Diálogo">
            <button type="button" class="mode-tab ${state.dialogueTab === "estacoes" ? "active" : ""}" data-dialogue-tab="estacoes">🔄 1. Rotação por Estações</button>
            <button type="button" class="mode-tab ${state.dialogueTab === "todaMat" ? "active" : ""}" data-dialogue-tab="todaMat">🇧🇷 2. Toda Matemática (MEC)</button>
            <button type="button" class="mode-tab ${state.dialogueTab === "pensamento" ? "active" : ""}" data-dialogue-tab="pensamento">🧠 3. Pensamento Matemático</button>
            <button type="button" class="mode-tab ${state.dialogueTab === "livros" ? "active" : ""}" data-dialogue-tab="livros">📚 4. Livros</button>
            <button type="button" class="mode-tab ${state.dialogueTab === "fotos" ? "active" : ""}" data-dialogue-tab="fotos">📸 5. Galeria de Fotografias</button>
            <button type="button" class="mode-tab ${state.dialogueTab === "tctMec" ? "active" : ""}" data-dialogue-tab="tctMec">🌐 6. Temas Contemporâneos (MEC)</button>
          </div>

          ${bodyHtml}
        `;

        // Bind Station Simulator & Image Uploader if on estacoes tab
        
        $main.querySelectorAll("select[data-station-idx]").forEach((sel) => {
          sel.addEventListener("change", (e) => {
            const idx = Number(sel.getAttribute("data-station-idx"));
            state.stationThemes[idx] = e.target.value;
            state.stationPreset = "custom";
            renderDialogue();
          });
        });
        $main.querySelectorAll("[data-station-preset]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const preset = btn.getAttribute("data-station-preset");
            const presets = {
              ef: ["1-1", "2-1", "3-1", "4-2", "8-1"],
              em: ["5-2", "5-3", "6-2", "7-1", "7-3"],
              misto: ["1-3", "4-1", "5-3", "6-1", "7-1"],
            };
            if (presets[preset]) {
              state.stationPreset = preset;
              state.stationThemes = presets[preset].slice();
              state.stationRound = 1;
              renderDialogue();
            }
          });
        });

        const prevBtn = document.getElementById("sim-prev");
        const nextBtn = document.getElementById("sim-next");
        if (prevBtn) prevBtn.addEventListener("click", () => {
          state.stationRound = state.stationRound === 1 ? 5 : state.stationRound - 1;
          renderDialogue();
        });
        if (nextBtn) nextBtn.addEventListener("click", () => {
          state.stationRound = state.stationRound === 5 ? 1 : state.stationRound + 1;
          renderDialogue();
        });

        const uploadInput = document.getElementById("station-img-upload");
        if (uploadInput) {
          uploadInput.addEventListener("change", (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              state.customStationImg = reader.result;
              showToast("Imagem carregada na página!");
              renderDialogue();
            };
            reader.readAsDataURL(file);
          });
        }

        const resetBtn = document.getElementById("station-img-reset");
        if (resetBtn) {
          resetBtn.addEventListener("click", () => {
            state.customStationImg = null;
            renderDialogue();
          });
        }
      }

      function renderLivroBase() {
        const lb = LIVRO_BASE;
        $breadcrumb.textContent = "Livro-Base da Disciplina • Matemática e Arte (Dirceu Zaleski Filho)";
        $main.innerHTML = `
          <section class="ficha-card">
            <div class="ficha-kicker">Obra de Referência da Disciplina • ${lb.collection}</div>
            <h1 class="ficha-title">📚 ${lb.title} — ${lb.author}</h1>
            <p style="margin:0.55rem 0 0;color:var(--muted);">${lb.overview}</p>
            <div class="ficha-meta">
              <div class="ficha-meta-item"><strong>Autor</strong>${lb.author}</div>
              <div class="ficha-meta-item"><strong>Editora & Ano</strong>${lb.publisher} • ${lb.year}</div>
              <div class="ficha-meta-item"><strong>Coordenação & Prefácio</strong>${lb.coordinator} • Prefácio: ${lb.preface}</div>
              <div class="ficha-meta-item"><strong>ISBN</strong><code>${lb.isbn}</code></div>
            </div>
          </section>

          <div class="topic-section accent-objetivo">
            <div class="topic-header">
              <span class="topic-num">§</span>
              <h2>Referência Bibliográfica (ABNT)</h2>
            </div>
            <p style="margin:0;font-family:Georgia,serif;font-size:0.94rem;">${lb.abnt}</p>
          </div>

          <h2 class="section-heading">📖 Panorama Geral dos Capítulos &amp; Vínculos com a Coletânea</h2>
          <p style="color:var(--muted);margin-top:-0.4rem;font-size:0.88rem;">Cada capítulo do livro de Dirceu Zaleski Filho fundamentou os seminários e as temáticas didáticas produzidas pelos grupos da disciplina.</p>

          <div class="card-grid">
            ${lb.chapters.map((c) => `
              <article class="topic-section" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;border-left:4px solid var(--primary);">
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;margin-bottom:0.35rem;">
                    <span class="card-kicker" style="margin:0;">${c.num}</span>
                    <span style="font-size:0.75rem;color:var(--muted);font-weight:600;">${c.pages}</span>
                  </div>
                  <h3 style="margin:0 0 0.45rem;color:var(--primary);font-size:1.02rem;">${c.title}</h3>
                  <p style="font-size:0.87rem;color:var(--text);margin:0 0 0.65rem;">${c.summary}</p>
                  <div style="margin-bottom:0.75rem;">
                    ${c.keywords.map((k) => `<span class="kw-pill">${k}</span>`).join("")}
                  </div>
                </div>
                <div style="padding-top:0.6rem;border-top:1px dashed var(--border);">
                  ${c.linkedChapter
                    ? `<button type="button" class="theme-chip" data-open-ch="${c.linkedChapter}">Ver Capítulo ${c.linkedChapter} dos Discentes →</button>`
                    : '<span style="font-size:0.79rem;color:var(--muted);">Fundamentação geral da disciplina</span>'}
                </div>
              </article>
            `).join("")}
          </div>
        `;
      }

      function renderBnccRef() {
        const tab = state.bnccRefTab;
        const levelMeta = {
          gerais: { title: "Competências Gerais da Educação Básica (1 a 10)", hasSkills: false },
          efIniciais: { title: "Ensino Fundamental — Anos Iniciais (1º ao 5º ano)", hasSkills: true, compKind: "ef", compList: BNCC.ef, skillList: BNCC.habEfIniciais, years: ["Todos", "1º ano", "2º ano", "3º ano", "4º ano", "5º ano"], units: ["Todas", "Números", "Álgebra", "Geometria", "Grandezas e Medidas", "Probabilidade e Estatística"] },
          efFinais: { title: "Ensino Fundamental — Anos Finais (6º ao 9º ano)", hasSkills: true, compKind: "ef", compList: BNCC.ef, skillList: BNCC.habEfFinais, years: ["Todos", "6º ano", "7º ano", "8º ano", "9º ano"], units: ["Todas", "Números", "Álgebra", "Geometria", "Grandezas e Medidas", "Probabilidade e Estatística"] },
          em: { title: "Ensino Médio — Matemática e suas Tecnologias", hasSkills: true, compKind: "em", compList: BNCC.em, skillList: BNCC.habEm, years: ["Todos", "Comp. 1", "Comp. 2", "Comp. 3", "Comp. 4", "Comp. 5"], units: null },
        };

        const cfg = levelMeta[tab] || levelMeta.efFinais;
        const showingSkills = cfg.hasSkills && state.bnccSubMode === "habilidades";
        const kind = tab === "gerais" ? "gerais" : (showingSkills ? "habilidades" : cfg.compKind);
        const baseList = tab === "gerais" ? BNCC.gerais : (showingSkills ? cfg.skillList : cfg.compList);

        $breadcrumb.textContent = `BNCC por Nível › ${cfg.title}`;

        const q = state.bnccRefQuery.trim().toLowerCase();
        const enriched = baseList.map((item) => ({ item, linked: getLinkedThemes(kind, item) }));
        const totalLinked = enriched.filter((e) => e.linked.length > 0).length;

        const filtered = enriched.filter(({ item, linked }) => {
          if (state.bnccOnlyLinked && linked.length === 0) return false;
          if (showingSkills && state.bnccYearFilter !== "Todos" && item.ano !== state.bnccYearFilter) return false;
          if (showingSkills && cfg.units && state.bnccUnitFilter !== "Todas" && item.unit !== state.bnccUnitFilter) return false;
          if (!q) return true;
          const hay = `${item.code} ${item.title || ""} ${item.ano || ""} ${item.unit || ""} ${item.text} ${linked.map((t) => t.title).join(" ")}`.toLowerCase();
          return hay.includes(q);
        });

        $main.innerHTML = `
          <h1 style="color:var(--primary);margin-top:0;">📘 BNCC — Competências e Habilidades por Nível</h1>
          <p style="color:var(--muted);margin-top:-0.35rem;">Catálogo integral da Matemática na BNCC (23 competências e 290 habilidades) organizado por etapa, com vínculos diretos às temáticas do livro.</p>

          <div class="mode-tabs" role="tablist" aria-label="Níveis da BNCC">
            <button type="button" class="mode-tab ${tab === "gerais" ? "active" : ""}" data-bncc-tab="gerais">🌐 Gerais (10)</button>
            <button type="button" class="mode-tab ${tab === "efIniciais" ? "active" : ""}" data-bncc-tab="efIniciais">🧒 EF Iniciais 1º–5º (126)</button>
            <button type="button" class="mode-tab ${tab === "efFinais" ? "active" : ""}" data-bncc-tab="efFinais">📐 EF Finais 6º–9º (121)</button>
            <button type="button" class="mode-tab ${tab === "em" ? "active" : ""}" data-bncc-tab="em">🎓 Ensino Médio (43)</button>
          </div>

          ${cfg.hasSkills ? `
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-bottom:0.85rem;">
              <button type="button" class="pill-btn ${showingSkills ? "active" : ""}" data-bncc-sub="habilidades">🏷️ Habilidades (${cfg.skillList.length})</button>
              <button type="button" class="pill-btn ${!showingSkills ? "active" : ""}" data-bncc-sub="competencias">📋 Competências Específicas (${cfg.compList.length})</button>
            </div>
          ` : ""}

          <div class="filter-toolbar">
            <input type="search" id="bncc-ref-search" value="${state.bnccRefQuery.replace(/"/g, "&quot;")}" placeholder="Pesquisar código (ex.: EF06MA18, EM13MAT105), palavra-chave ou temática...">
            <button type="button" class="pill-btn ${state.bnccOnlyLinked ? "active" : ""}" id="bncc-only-linked">
              ${state.bnccOnlyLinked ? "✓ Apenas vinculadas ao livro" : "Mostrar apenas vinculadas"}
            </button>
          </div>

          ${showingSkills ? `
            <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.65rem;align-items:center;">
              <span style="font-size:0.76rem;font-weight:700;color:var(--muted);text-transform:uppercase;">${tab === "em" ? "Competência:" : "Ano:"}</span>
              ${cfg.years.map((y) => `<button type="button" class="pill-btn ${state.bnccYearFilter === y ? "active" : ""}" data-bncc-year="${y}">${y}</button>`).join("")}
            </div>
            ${cfg.units ? `
              <div style="display:flex;flex-wrap:wrap;gap:0.35rem;margin-bottom:0.85rem;align-items:center;">
                <span style="font-size:0.76rem;font-weight:700;color:var(--muted);text-transform:uppercase;">Unidade:</span>
                ${cfg.units.map((u) => `<button type="button" class="pill-btn ${state.bnccUnitFilter === u ? "active" : ""}" data-bncc-unit="${u}">${u}</button>`).join("")}
              </div>
            ` : ""}
          ` : ""}

          <p style="font-size:0.84rem;color:var(--muted);margin:0 0 0.9rem;">
            <strong>${cfg.title}:</strong> ${totalLinked} de ${baseList.length} vinculadas às temáticas do livro • Exibindo <strong>${filtered.length}</strong>.
          </p>

          ${filtered.length ? filtered.map(({ item, linked }) => `
            <article class="bncc-ref-card ${linked.length ? "" : "bncc-empty"}" id="${item.id}">
              <div class="bncc-ref-top">
                <div class="bncc-ref-title">
                  <span class="bncc-pill">${item.code}</span>
                  <h3>${item.title ? item.title : `${item.ano} • ${item.unit}`}</h3>
                </div>
                <span class="bncc-count-badge ${linked.length ? "" : "none"}">
                  ${linked.length ? `${linked.length} ${linked.length === 1 ? "temática vinculada" : "temáticas vinculadas"}` : "Disponível para novas temáticas"}
                </span>
              </div>
              <p class="bncc-ref-text">${item.text}</p>
              <div class="bncc-linked-row">
                <span class="bncc-linked-label">Temáticas:</span>
                ${linked.length
                  ? linked.map((t) => `<button type="button" class="theme-chip" data-open-theme="${t.id}">${t.code} • ${t.title} →</button>`).join("")
                  : '<span style="font-size:0.82rem;color:var(--muted);">Ainda sem temática vinculada nesta coletânea.</span>'}
              </div>
            </article>
          `).join("") : `
            <div class="topic-section" style="text-align:center;padding:1.75rem;">
              <p style="color:var(--muted);">Nenhum item encontrado com esse filtro.</p>
            </div>
          `}

          <div class="bncc-source-box">
            <strong>Fonte de referência:</strong> Base Nacional Comum Curricular — BNCC (BRASIL, 2017–2018), conforme quadros completos compilados pelo Grupo de Estudos e Pesquisas em Educação Matemática nas Escolas (GEPEME / UNEMAT).
          </div>
        `;

        const input = document.getElementById("bncc-ref-search");
        if (input) {
          input.addEventListener("input", (e) => {
            state.bnccRefQuery = e.target.value;
            const pos = e.target.selectionStart;
            renderBnccRef();
            const again = document.getElementById("bncc-ref-search");
            if (again) { again.focus(); again.setSelectionRange(pos, pos); }
          });
        }

        const onlyBtn = document.getElementById("bncc-only-linked");
        if (onlyBtn) {
          onlyBtn.addEventListener("click", () => {
            state.bnccOnlyLinked = !state.bnccOnlyLinked;
            renderBnccRef();
          });
        }

        if (state.bnccTargetId) {
          const targetEl = document.getElementById(state.bnccTargetId);
          state.bnccTargetId = null;
          if (targetEl) {
            setTimeout(() => {
              targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
              targetEl.classList.add("highlight-pulse");
              setTimeout(() => targetEl.classList.remove("highlight-pulse"), 2400);
            }, 60);
          }
        }
      }

      function renderLiveQuiz() {
        const root = document.getElementById("live-quiz-root");
        if (!root) return;
        const qs = SAMPLE_QUIZ.questions;
        if (state.quizIdx >= qs.length) {
          root.innerHTML = `
            <div class="quiz-box" style="text-align:center;">
              <div class="card-kicker">Quiz Concluído!</div>
              <h4 style="margin:0.2rem 0 0.5rem;color:var(--primary);font-size:1.15rem;">Pontuação: ${state.quizScore} de ${qs.length} acertos</h4>
              <p style="font-size:0.86rem;color:var(--muted);">Experimente novamente ou abra a versão completa no Wordwall.</p>
              <button type="button" class="ctrl-btn active-ctrl" id="quiz-restart">🔄 Jogar novamente</button>
            </div>
          `;
          document.getElementById("quiz-restart").addEventListener("click", () => {
            state.quizIdx = 0; state.quizScore = 0; state.quizAnswered = null;
            renderLiveQuiz();
          });
          return;
        }
        const cur = qs[state.quizIdx];
        root.innerHTML = `
          <div class="quiz-box">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.4rem;">
              <span class="card-kicker" style="margin:0;">▶ Teste o Quiz ao Vivo • Questão ${cur.n} de ${qs.length}</span>
              <span style="font-size:0.8rem;font-weight:700;color:var(--sage);">Acertos: ${state.quizScore}</span>
            </div>
            <p style="font-weight:700;margin:0.55rem 0 0.35rem;color:var(--primary);">${cur.n}. ${cur.q}</p>
            <div class="quiz-opts">
              ${cur.opts.map((opt) => {
                let cls = "quiz-opt-btn";
                if (state.quizAnswered !== null) {
                  if (opt === cur.ans) cls += " correct";
                  else if (opt === state.quizAnswered) cls += " wrong";
                }
                return `<button type="button" class="${cls}" data-quiz-opt="${opt.replace(/"/g, "&quot;")}" ${state.quizAnswered !== null ? "disabled" : ""}>${opt}</button>`;
              }).join("")}
            </div>
            ${state.quizAnswered !== null ? `
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.5rem;">
                <span style="font-size:0.84rem;font-weight:700;color:${state.quizAnswered === cur.ans ? "var(--sage)" : "#b91c1c"};">
                  ${state.quizAnswered === cur.ans ? "✓ Resposta correta!" : `✗ Gabarito: ${cur.ans}`}
                </span>
                <button type="button" class="ctrl-btn active-ctrl" id="quiz-next">${state.quizIdx === qs.length - 1 ? "Ver resultado →" : "Próxima questão →"}</button>
              </div>
            ` : ""}
          </div>
        `;
        root.querySelectorAll("[data-quiz-opt]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const chosen = btn.getAttribute("data-quiz-opt");
            state.quizAnswered = chosen;
            if (chosen === cur.ans) state.quizScore++;
            renderLiveQuiz();
          });
        });
        const nextBtn = document.getElementById("quiz-next");
        if (nextBtn) nextBtn.addEventListener("click", () => {
          state.quizIdx++; state.quizAnswered = null;
          renderLiveQuiz();
        });
      }

      function renderBncc() {
        $breadcrumb.textContent = "Mapa Curricular e Índice BNCC";
        const q = state.bnccQuery.trim().toLowerCase();
        const filtered = ALL_THEMES.filter((t) => {
          const stageOk = state.stageFilter === "Todos" || t.stage.includes(state.stageFilter);
          const qOk = !q || t.searchText.includes(q);
          return stageOk && qOk;
        });

        $main.innerHTML = `
          <h1 style="color:var(--primary);margin-top:0;">🧭 Mapa Curricular e Índice BNCC</h1>
          <p style="color:var(--muted);margin-top:-0.35rem;">Filtre as temáticas por etapa de ensino, código da BNCC, conteúdo matemático ou discente. Clique em qualquer código BNCC para abrir a consulta completa.</p>

          <div class="filter-toolbar">
            <input type="search" id="bncc-search-input" value="${state.bnccQuery.replace(/"/g, "&quot;")}" placeholder="Buscar por código (ex.: EF06MA18, EM13MAT), artista ou conteúdo...">
            <div class="filter-pills">
              ${["Todos", "Ensino Superior", "Ensino Fundamental", "Ensino Médio"].map((st) => `
                <button type="button" class="pill-btn ${state.stageFilter === st ? "active" : ""}" data-stage="${st}">${st}</button>
              `).join("")}
            </div>
          </div>

          <p style="font-size:0.84rem;color:var(--muted);margin:0 0 0.75rem;">Exibindo <strong>${filtered.length}</strong> de ${ALL_THEMES.length} temáticas.</p>

          <div class="table-wrap">
            <table class="bncc-table">
              <thead>
                <tr>
                  <th>Cap.</th>
                  <th>Temática</th>
                  <th>Ano / Etapa</th>
                  <th>Duração</th>
                  <th>Habilidades BNCC</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length ? filtered.map((t) => `
                  <tr>
                    <td>${t.isProfessor ? '<span class="prof-badge">Docente</span>' : `<strong>Cap. ${t.chNum}</strong>`}</td>
                    <td>
                      <button type="button" class="table-link-btn" data-open-theme="${t.id}">Temática ${t.code} — ${t.title}</button>
                      <div style="font-size:0.78rem;color:var(--muted);margin-top:0.2rem;">${t.discentes}</div>
                    </td>
                    <td>${t.ano}</td>
                    <td>${t.aulas}</td>
                    <td>${t.bncc.length ? t.bncc.map((c) => `<button type="button" class="bncc-pill bncc-link-btn" data-open-bncc="habilidades" data-bncc-target="hab-${c}">${c}</button>`).join(" ") : '<span style="color:var(--muted);font-size:0.8rem;">Ver texto</span>'}</td>
                  </tr>
                `).join("") : `
                  <tr><td colspan="5" style="text-align:center;color:var(--muted);padding:1.5rem;">Nenhuma temática encontrada com esse filtro.</td></tr>
                `}
              </tbody>
            </table>
          </div>
        `;

        const input = document.getElementById("bncc-search-input");
        if (input) {
          input.addEventListener("input", (e) => {
            state.bnccQuery = e.target.value;
            const pos = e.target.selectionStart;
            renderBncc();
            const again = document.getElementById("bncc-search-input");
            if (again) { again.focus(); again.setSelectionRange(pos, pos); }
          });
        }
      }

      function renderFavorites() {
        $breadcrumb.textContent = "Temáticas Favoritas";
        const favs = ALL_THEMES.filter((t) => state.favorites.has(t.id));
        $main.innerHTML = `
          <h1 style="color:var(--primary);margin-top:0;">⭐ Temáticas Favoritas</h1>
          ${favs.length ? `
            <div class="card-grid">
              ${favs.map((t) => `
                <article class="book-card" data-open-theme="${t.id}">
                  <div>
                    <div class="card-kicker">Temática ${t.code} • Cap. ${t.chNum}</div>
                    <h3>${t.title}</h3>
                    <p class="card-sub">${t.ano} • ${t.aulas}</p>
                  </div>
                  <div class="card-footer">
                    <span>${t.bncc.slice(0, 2).map((c) => `<span class="bncc-pill">${c}</span>`).join(" ")}</span>
                    <span>Abrir →</span>
                  </div>
                </article>
              `).join("")}
            </div>
          ` : `
            <div class="topic-section" style="text-align:center;padding:2rem;">
              <p style="color:var(--muted);margin-bottom:1rem;">Você ainda não favoritou nenhuma temática. Abra uma temática e clique em <strong>☆ Favoritar</strong> para salvá-la aqui.</p>
              <button type="button" class="pill-btn active" data-nav="home">Explorar todas as temáticas</button>
            </div>
          `}
        `;
      }

      function renderChapter(chNum) {
        const ch = DATA.chapters.find((c) => c.num === chNum);
        if (!ch) return renderHome();
        $breadcrumb.textContent = ch.isProfessor ? "Temáticas do Professor (Ensino Superior → Educação Básica)" : `Capítulo ${ch.num} — ${ch.title}`;

        $main.innerHTML = `
          <div class="ficha-card">
            <div class="ficha-kicker">${ch.isProfessor ? "🎓 Formação Docente • Ensino Superior → Educação Básica" : `Capítulo ${ch.num}`}</div>
            <h1 class="ficha-title">${ch.title}</h1>
            <div class="ficha-meta">
              <div class="ficha-meta-item"><strong>Tema do Seminário</strong>${ch.temaSeminario}</div>
              <div class="ficha-meta-item"><strong>Discentes</strong>${ch.discentes}</div>
              <div class="ficha-meta-item"><strong>Temáticas neste capítulo</strong>${ch.themes.length} ${ch.themes.length === 1 ? "temática" : "temáticas"}</div>
            </div>
          </div>

          <h2 class="section-heading">✨ Temáticas deste capítulo</h2>
          <div class="card-grid">
            ${ch.themes.map((t) => `
              <article class="book-card" data-open-theme="${t.id}">
                <div>
                  <div class="card-kicker">Temática ${t.code}</div>
                  <h3>${t.title}</h3>
                  <p class="card-sub">${t.summary}</p>
                </div>
                <div class="card-footer">
                  <span>${t.ano}</span>
                  <span>Ler →</span>
                </div>
              </article>
            `).join("")}
          </div>
        `;
      }

      function renderBnccQuickBar(t, secNum) {
        if (secNum === 4 && t.cg.length) {
          return `<div class="bncc-quick-links"><span class="bncc-linked-label">Consultar na BNCC:</span>${t.cg.map((n) => `<button type="button" class="bncc-pill bncc-link-btn" data-open-bncc="gerais" data-bncc-target="cg-${n}">CG ${n} ↗</button>`).join("")}</div>`;
        }
        if (secNum === 5 && (t.ceEf.length || t.ceEm.length)) {
          const efBtns = t.ceEf.map((n) => `<button type="button" class="bncc-pill bncc-link-btn" data-open-bncc="ef" data-bncc-target="ef-${n}">CE-EF ${n} ↗</button>`).join("");
          const emBtns = t.ceEm.map((n) => `<button type="button" class="bncc-pill bncc-link-btn" data-open-bncc="em" data-bncc-target="em-${n}">CE-EM ${n} ↗</button>`).join("");
          return `<div class="bncc-quick-links"><span class="bncc-linked-label">Consultar na BNCC:</span>${efBtns}${emBtns}</div>`;
        }
        return "";
      }

      function renderTheme(themeId) {
        const idx = ALL_THEMES.findIndex((t) => t.id === themeId);
        if (idx === -1) return renderHome();
        const t = ALL_THEMES[idx];
        const prev = idx > 0 ? ALL_THEMES[idx - 1] : null;
        const next = idx < ALL_THEMES.length - 1 ? ALL_THEMES[idx + 1] : null;
        const isFav = state.favorites.has(t.id);

        $breadcrumb.textContent = `${t.isProfessor ? "Temáticas do Professor" : `Cap. ${t.chNum}`} › Temática ${t.code} — ${t.title}`;

        const modeSets = {
          full: null,
          classroom: new Set([9, 10, 12, 17, 18, 19]),
          planning: new Set([1, 2, 3, 4, 5, 6, 7, 8, 11, 13, 14, 15, 16]),
        };

        const activeSet = modeSets[state.themeMode];
        const visibleSections = activeSet
          ? t.sections.filter((s) => activeSet.has(s.num))
          : t.sections;

        const accentFor = (n) => {
          if (n === 1) return "accent-objetivo";
          if (n === 4 || n === 5 || n === 6) return "accent-bncc";
          if (n === 14) return "accent-avaliacao";
          if (n === 17) return "accent-roteiro";
          return "";
        };

        const compBadges = [
          ...t.cg.map((n) => `<button type="button" class="bncc-pill bncc-link-btn" data-open-bncc="gerais" data-bncc-target="cg-${n}">CG ${n}</button>`),
          ...t.ceEf.map((n) => `<button type="button" class="bncc-pill bncc-link-btn" data-open-bncc="ef" data-bncc-target="ef-${n}">CE-EF ${n}</button>`),
          ...t.ceEm.map((n) => `<button type="button" class="bncc-pill bncc-link-btn" data-open-bncc="em" data-bncc-target="em-${n}">CE-EM ${n}</button>`),
        ].join(" ");

        $main.innerHTML = `
          <section class="ficha-card">
            <div class="ficha-top">
              <div>
                <div class="ficha-kicker">${t.isProfessor ? "🎓 Temáticas do Professor • Ensino Superior → Educação Básica" : `Capítulo ${t.chNum} • ${t.chTitle}`}</div>
                <h1 class="ficha-title">Temática ${t.code} — ${t.title}</h1>
              </div>
              <div class="ficha-actions">
                <button type="button" class="ctrl-btn ${isFav ? "active-ctrl" : ""}" id="fav-toggle">${isFav ? "⭐ Favoritada" : "☆ Favoritar"}</button>
                <button type="button" class="ctrl-btn" id="print-btn">🖨️ Imprimir</button>
              </div>
            </div>
            <div class="ficha-meta">
              <div class="ficha-meta-item"><strong>${t.isProfessor ? "Autoria" : "Discentes"}</strong>${t.discentes}</div>
              <div class="ficha-meta-item"><strong>Ano / Etapa</strong>${t.ano}</div>
              <div class="ficha-meta-item"><strong>Duração</strong>${t.aulas}</div>
              <div class="ficha-meta-item"><strong>Competências BNCC</strong>${compBadges || "Ver seções 4–5"}</div>
              <div class="ficha-meta-item"><strong>Habilidades BNCC</strong>${t.bncc.length ? t.bncc.map((c) => `<button type="button" class="bncc-pill bncc-link-btn" data-open-bncc="habilidades" data-bncc-target="hab-${c}">${c}</button>`).join(" ") : "Consultar seção 6"}</div>
            </div>
          </section>

          ${t.extraHtmlTop || ""}
          <div class="sticky-page-nav" aria-label="Navegação rápida na temática">
            <div class="mode-tabs" role="tablist" aria-label="Modo de visualização">
              <button type="button" class="mode-tab ${state.themeMode === "full" ? "active" : ""}" data-mode="full">📖 Tudo (${t.sections.length})</button>
              <button type="button" class="mode-tab ${state.themeMode === "single" ? "active" : ""}" data-mode="single">🗂️ 1 por vez</button>
              <button type="button" class="mode-tab ${state.themeMode === "classroom" ? "active" : ""}" data-mode="classroom">🎯 Sala de Aula</button>
              <button type="button" class="mode-tab ${state.themeMode === "planning" ? "active" : ""}" data-mode="planning">📋 BNCC</button>
            </div>
            <select class="sec-select" id="sec-jump-select" aria-label="Ir diretamente para um tópico">
              <option value="">Ir para tópico…</option>
              ${t.sections.map((s) => `<option value="${s.num}" ${state.themeMode === "single" && state.activeTopicNum === s.num ? "selected" : ""}>${s.num}. ${s.title}</option>`).join("")}
            </select>
          </div>

          ${state.themeMode === "single" ? (() => {
            const cur = t.sections.find((x) => x.num === state.activeTopicNum) || t.sections[0];
            const cIdx = t.sections.findIndex((x) => x.num === cur.num);
            const prevSec = cIdx > 0 ? t.sections[cIdx - 1] : null;
            const nextSec = cIdx < t.sections.length - 1 ? t.sections[cIdx + 1] : null;
            return `
              <div class="jump-strip">
                ${t.sections.map((s) => `<button type="button" class="jump-btn ${s.num === cur.num ? "active-ctrl" : ""}" data-select-topic="${s.num}">${s.num}</button>`).join("")}
              </div>
              <article class="topic-section ${accentFor(cur.num)}" id="sec-${cur.num}">
                <div class="topic-header">
                  <span class="topic-num">${cur.num}</span>
                  <h2>${cur.title}</h2>
                </div>
                <div class="topic-body">${cur.html}${renderBnccQuickBar(t, cur.num)}</div>
                <div class="topic-stepper">
                  <button type="button" class="ctrl-btn" ${prevSec ? `data-select-topic="${prevSec.num}"` : "disabled"}>← ${prevSec ? `${prevSec.num}. ${prevSec.title.split(" ")[0]}` : "Início"}</button>
                  <span style="font-size:0.8rem;color:var(--muted);font-weight:700;">Tópico ${cIdx + 1} de ${t.sections.length}</span>
                  <button type="button" class="ctrl-btn active-ctrl" ${nextSec ? `data-select-topic="${nextSec.num}"` : "disabled"}>${nextSec ? `${nextSec.num}. ${nextSec.title.split(" ")[0]}` : "Fim"} →</button>
                </div>
              </article>
            `;
          })() : visibleSections.map((s) => `
            <article class="topic-section ${accentFor(s.num)}" id="sec-${s.num}">
              <div class="topic-header">
                <span class="topic-num">${s.num}</span>
                <h2>${s.title}</h2>
              </div>
              <div class="topic-body">${s.html}${renderBnccQuickBar(t, s.num)}</div>
            </article>
          `).join("")}

          <nav class="pager" aria-label="Navegação entre temáticas">
            ${prev ? `
              <button type="button" class="pager-btn prev" data-open-theme="${prev.id}">
                <span class="pager-label">← Anterior</span>
                <span class="pager-title">Temática ${prev.code} — ${prev.title}</span>
              </button>
            ` : '<div></div>'}
            ${next ? `
              <button type="button" class="pager-btn next" data-open-theme="${next.id}">
                <span class="pager-label">Próxima →</span>
                <span class="pager-title">Temática ${next.code} — ${next.title}</span>
              </button>
            ` : '<div></div>'}
          </nav>
        `;

        $main.querySelectorAll('img[data-gal-src]').forEach((imgEl) => {
          const gItem = (DATA.gallery || [])[Number(imgEl.getAttribute('data-gal-src'))];
          if (gItem) imgEl.src = gItem.src;
        });

        $main.querySelectorAll('input[type="checkbox"][data-check-key]').forEach((cb) => {
          const k = cb.getAttribute("data-check-key");
          if (state.checks[k]) cb.checked = true;
          cb.addEventListener("change", () => {
            state.checks[k] = cb.checked;
            persist();
          });
        });

        const favBtn = document.getElementById("fav-toggle");
        if (favBtn) {
          favBtn.addEventListener("click", () => {
            if (state.favorites.has(t.id)) {
              state.favorites.delete(t.id);
              showToast("Removida dos favoritos");
            } else {
              state.favorites.add(t.id);
              showToast("Salva nos favoritos!");
            }
            persist();
            renderSidebar();
            renderTheme(t.id);
          });
        }

        
        const secSelect = document.getElementById("sec-jump-select");
        if (secSelect) {
          secSelect.addEventListener("change", (e) => {
            const num = Number(e.target.value);
            if (!num) return;
            if (state.themeMode === "single") {
              state.activeTopicNum = num;
              renderTheme(t.id);
            } else {
              const el = document.getElementById("sec-" + num);
              if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
              else {
                state.themeMode = "full";
                renderTheme(t.id);
                setTimeout(() => {
                  const el2 = document.getElementById("sec-" + num);
                  if (el2) el2.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 40);
              }
            }
          });
        }

        // Bind editable Game Planner form (P.4)
        $main.querySelectorAll("[data-plan-key]").forEach((field) => {
          const k = field.getAttribute("data-plan-key");
          if (state.gamePlan[k]) field.value = state.gamePlan[k];
          field.addEventListener("input", () => {
            state.gamePlan[k] = field.value;
            persist();
          });
        });
        renderLiveQuiz();
        const clearPlanBtn = document.getElementById("planner-clear");
        if (clearPlanBtn) {
          clearPlanBtn.addEventListener("click", () => {
            state.gamePlan = {};
            persist();
            showToast("Ficha limpa!");
            renderTheme(t.id);
          });
        }

        const printBtn = document.getElementById("print-btn");
        if (printBtn) {
          printBtn.addEventListener("click", () => window.print());
        }
      }


      const $dockPrev = document.getElementById("dock-prev");
      const $dockNext = document.getElementById("dock-next");
      const $dockToc = document.getElementById("dock-toc");
      const $dockTop = document.getElementById("dock-top");
      const $tocPop = document.getElementById("toc-popover");

      function updateQuickDock() {
        $tocPop.classList.remove("open");
        if (state.view === "theme") {
          const idx = ALL_THEMES.findIndex((x) => x.id === state.themeId);
          const t = ALL_THEMES[idx];
          $dockPrev.disabled = idx <= 0;
          $dockNext.disabled = idx < 0 || idx >= ALL_THEMES.length - 1;
          $dockToc.style.display = "inline-flex";
          if (t) {
            $tocPop.innerHTML = `
              <div class="toc-pop-title">
                <span>Tópicos da Temática ${t.code}</span>
                <button type="button" class="ctrl-btn" id="toc-close" style="padding:0.1rem 0.45rem;">✕</button>
              </div>
              ${t.sections.map((s) => `<button type="button" class="toc-pop-item" data-toc-num="${s.num}"><strong>${s.num}.</strong> ${s.title}</button>`).join("")}
            `;
          }
        } else {
          $dockPrev.disabled = true;
          $dockNext.disabled = true;
          $dockToc.style.display = "none";
        }
      }

      $dockPrev.addEventListener("click", () => {
        const idx = ALL_THEMES.findIndex((x) => x.id === state.themeId);
        if (idx > 0) {
          const prev = ALL_THEMES[idx - 1];
          state.themeId = prev.id;
          state.activeTopicNum = 1;
          state.openChapters.add(prev.chNum);
          renderAll();
        }
      });
      $dockNext.addEventListener("click", () => {
        const idx = ALL_THEMES.findIndex((x) => x.id === state.themeId);
        if (idx >= 0 && idx < ALL_THEMES.length - 1) {
          const next = ALL_THEMES[idx + 1];
          state.themeId = next.id;
          state.activeTopicNum = 1;
          state.openChapters.add(next.chNum);
          renderAll();
        }
      });
      $dockToc.addEventListener("click", () => {
        $tocPop.classList.toggle("open");
      });
      $dockTop.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });

      function renderAll(skipScroll) {
        applyAppearance();
        renderSidebar();
        if (state.view === "home") renderHome();
        else if (state.view === "dialogue") renderDialogue();
        else if (state.view === "livroBase") renderLivroBase();
        else if (state.view === "bnccRef") renderBnccRef();
        else if (state.view === "bncc") renderBncc();
        else if (state.view === "palestrantes") renderPalestrantes();
        else if (state.view === "atividades") renderAtividades();
        else if (state.view === "gallery") renderGallery();
        else if (state.view === "favorites") renderFavorites();
        else if (state.view === "chapter") renderChapter(state.chapterNum);
        else if (state.view === "theme") renderTheme(state.themeId);
        updateTopNav();
        updateQuickDock();
        if (!skipScroll) window.scrollTo({ top: 0, behavior: "smooth" });
      }

      document.addEventListener("click", (e) => {
        const spkFilter = e.target.closest("[data-speaker-filter]");
        if (spkFilter) {
          state.speakerFilter = spkFilter.getAttribute("data-speaker-filter");
          renderPalestrantes();
          return;
        }
        const actFilter = e.target.closest("[data-activity-filter]");
        if (actFilter) {
          state.activityFilter = actFilter.getAttribute("data-activity-filter");
          if (state.view === "atividades") renderAtividades();
          else renderHome();
          return;
        }
        const openSpk = e.target.closest("[data-open-speaker]");
        if (openSpk) {
          openSpeakerLightbox(Number(openSpk.getAttribute("data-open-speaker")));
          return;
        }
        const openBncc = e.target.closest("[data-open-bncc]");
        if (openBncc) {
          const rawTab = openBncc.getAttribute("data-open-bncc");
          const targetId = openBncc.getAttribute("data-bncc-target") || "";
          state.view = "bnccRef";
          if (rawTab === "habilidades") {
            const skillCode = targetId.replace(/^hab-/, "");
            state.bnccRefTab = resolveBnccTabForSkill(skillCode);
            state.bnccSubMode = "habilidades";
          } else if (rawTab === "ef") {
            state.bnccRefTab = "efFinais";
            state.bnccSubMode = "competencias";
          } else if (rawTab === "em") {
            state.bnccRefTab = "em";
            state.bnccSubMode = "competencias";
          } else {
            state.bnccRefTab = rawTab;
          }
          state.bnccTargetId = targetId;
          state.bnccRefQuery = "";
          state.bnccOnlyLinked = false;
          state.bnccYearFilter = "Todos";
          state.bnccUnitFilter = "Todas";
          closeMobileSidebar();
          renderAll(true);
          return;
        }

        
        const selTopic = e.target.closest("[data-select-topic]");
        if (selTopic) {
          state.activeTopicNum = Number(selTopic.getAttribute("data-select-topic"));
          renderTheme(state.themeId);
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }

        const tocItem = e.target.closest("[data-toc-num]");
        if (tocItem) {
          const num = Number(tocItem.getAttribute("data-toc-num"));
          $tocPop.classList.remove("open");
          if (state.themeMode === "single") {
            state.activeTopicNum = num;
            renderTheme(state.themeId);
            window.scrollTo({ top: 0, behavior: "smooth" });
          } else {
            const el = document.getElementById("sec-" + num);
            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
            else {
              state.themeMode = "full";
              renderTheme(state.themeId);
              setTimeout(() => {
                const el2 = document.getElementById("sec-" + num);
                if (el2) el2.scrollIntoView({ behavior: "smooth", block: "start" });
              }, 40);
            }
          }
          return;
        }

        if (e.target.closest("#toc-close")) {
          $tocPop.classList.remove("open");
          return;
        }

        const openDiag = e.target.closest("[data-open-dialogue]");
        if (openDiag) {
          state.view = "dialogue";
          state.dialogueTab = openDiag.getAttribute("data-open-dialogue");
          closeMobileSidebar();
          renderAll();
          return;
        }

        const dTab = e.target.closest("[data-dialogue-tab]");
        if (dTab) {
          state.dialogueTab = dTab.getAttribute("data-dialogue-tab");
          renderDialogue();
          return;
        }

        const bnccTab = e.target.closest("[data-bncc-tab]");
        if (bnccTab) {
          state.bnccRefTab = bnccTab.getAttribute("data-bncc-tab");
          state.bnccYearFilter = "Todos";
          state.bnccUnitFilter = "Todas";
          renderBnccRef();
          return;
        }

        const bnccSub = e.target.closest("[data-bncc-sub]");
        if (bnccSub) {
          state.bnccSubMode = bnccSub.getAttribute("data-bncc-sub");
          renderBnccRef();
          return;
        }

        const bnccYear = e.target.closest("[data-bncc-year]");
        if (bnccYear) {
          state.bnccYearFilter = bnccYear.getAttribute("data-bncc-year");
          renderBnccRef();
          return;
        }

        const bnccUnit = e.target.closest("[data-bncc-unit]");
        if (bnccUnit) {
          state.bnccUnitFilter = bnccUnit.getAttribute("data-bncc-unit");
          renderBnccRef();
          return;
        }

        const gFilter = e.target.closest("[data-gallery-filter]");
        if (gFilter) {
          state.galleryFilter = gFilter.getAttribute("data-gallery-filter");
          if (state.view === "gallery") renderGallery();
          else if (state.view === "dialogue") renderDialogue();
          return;
        }

        if (e.target.closest("#lb-close") || e.target.id === "photo-lightbox") {
          closeLightbox();
          return;
        }
        if (e.target.closest("#lb-prev")) {
          const items = DATA.gallery || [];
          if (items.length) openLightbox((state.lightboxIdx - 1 + items.length) % items.length);
          return;
        }
        if (e.target.closest("#lb-next")) {
          const items = DATA.gallery || [];
          if (items.length) openLightbox((state.lightboxIdx + 1) % items.length);
          return;
        }
        if (e.target.closest("#lb-open-theme")) {
          const tid = e.target.closest("#lb-open-theme").getAttribute("data-open-theme");
          closeLightbox();
          if (tid) {
            state.view = "theme";
            state.themeId = tid;
            renderAll();
          }
          return;
        }

        const lbCard = e.target.closest("[data-lightbox-idx]");
        if (lbCard && !e.target.closest("[data-open-theme]")) {
          openLightbox(Number(lbCard.getAttribute("data-lightbox-idx")));
          return;
        }

        const navBtn = e.target.closest("[data-nav]");
        if (navBtn) {
          state.view = navBtn.getAttribute("data-nav");
          closeMobileSidebar();
          renderAll();
          return;
        }

        const toggleCh = e.target.closest("[data-toggle-ch]");
        if (toggleCh) {
          const num = Number(toggleCh.getAttribute("data-toggle-ch"));
          if (state.openChapters.has(num)) state.openChapters.delete(num);
          else state.openChapters.add(num);
          renderSidebar();
          return;
        }

        const openCh = e.target.closest("[data-open-ch]");
        if (openCh) {
          const num = Number(openCh.getAttribute("data-open-ch"));
          state.view = "chapter";
          state.chapterNum = num;
          state.openChapters.add(num);
          closeMobileSidebar();
          renderAll();
          return;
        }

        const openTheme = e.target.closest("[data-open-theme]");
        if (openTheme) {
          const tid = openTheme.getAttribute("data-open-theme");
          const t = ALL_THEMES.find((x) => x.id === tid);
          if (t) {
            state.view = "theme";
            state.themeId = tid;
            state.activeTopicNum = 1;
            state.openChapters.add(t.chNum);
            closeMobileSidebar();
            renderAll();
          }
          return;
        }

        const stageBtn = e.target.closest("[data-stage]");
        if (stageBtn) {
          state.stageFilter = stageBtn.getAttribute("data-stage");
          renderHome();
          return;
        }

        const layoutBtn = e.target.closest("[data-home-layout]");
        if (layoutBtn) {
          state.homeLayout = layoutBtn.getAttribute("data-home-layout");
          renderHome();
          return;
        }

        const modeBtn = e.target.closest("[data-mode]");
        if (modeBtn) {
          state.themeMode = modeBtn.getAttribute("data-mode");
          renderTheme(state.themeId);
          return;
        }

        const jumpBtn = e.target.closest("[data-jump]");
        if (jumpBtn) {
          const target = document.getElementById(jumpBtn.getAttribute("data-jump"));
          if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
      });

      document.getElementById("sidebar-search").addEventListener("input", (e) => {
        state.search = e.target.value;
        renderSidebar();
      });

      document.getElementById("menu-btn").addEventListener("click", () => {
        $sidebar.classList.toggle("open");
        $overlay.classList.toggle("show");
      });
      $overlay.addEventListener("click", closeMobileSidebar);

      document.getElementById("font-dec").addEventListener("click", () => {
        state.fontSize = Math.max(13, state.fontSize - 1);
        persist();
        applyAppearance();
      });
      document.getElementById("font-inc").addEventListener("click", () => {
        state.fontSize = Math.min(21, state.fontSize + 1);
        persist();
        applyAppearance();
      });
      $themeBtn.addEventListener("click", () => {
        const order = ["light", "sepia", "dark"];
        state.theme = order[(order.indexOf(state.theme) + 1) % order.length];
        persist();
        applyAppearance();
      });

      window.addEventListener("scroll", () => {
        const docH = document.documentElement.scrollHeight - window.innerHeight;
        const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
        $progress.style.width = pct + "%";
      }, { passive: true });

      document.addEventListener("keydown", (e) => {
        if (state.lightboxIdx < 0) return;
        const items = DATA.gallery || [];
        if (e.key === "Escape") closeLightbox();
        else if (e.key === "ArrowLeft" && items.length) openLightbox((state.lightboxIdx - 1 + items.length) % items.length);
        else if (e.key === "ArrowRight" && items.length) openLightbox((state.lightboxIdx + 1) % items.length);
      });

      renderAll();
    })();
  