# Arte e Educação Matemática — Livro Interativo HTML5 (Versão Modular)

Este pacote organiza o livro interativo em arquivos separados para facilitar a leitura, a manutenção e a adição de novas fotografias, palestrantes e atividades.

## Estrutura dos Arquivos

- `index.html` — Estrutura principal da página.
- `styles.css` — Folha de estilos (temas claro, sépia e escuro, responsividade, cartazes e tabelas).
- `app.js` — Lógica interativa, navegação entre abas, filtros, simulador de estações e lightbox.
- `geral.json` — Conteúdo geral do livro: capítulos, temáticas didáticas, BNCC, Midiateca (incluindo o *Guia Prático de Temas Contemporâneos Transversais na BNCC — MEC*), livro-base e quiz.
- `imagens.json` — Catálogo das **106 fotografias** da galeria (com as 2 fotos da Aula 3 removidas e as 24 novas fotos da pasta do Google Drive integradas).
- `palestrantes.json` — Catálogo dos **9 cards** da aba **Palestrantes e Ações Formativas**.
- `atividades.json` — **Quadro Final de Atividades por Data** (cronograma completo 2026-2).
- `img/galeria/` — Arquivos `.jpg` da galeria de fotografias.
- `img/palestrantes/` — Cartazes `.jpg` dos palestrantes e ações de extensão.

## Como adicionar novas imagens

1. Copie o novo arquivo `.jpg` ou `.png` para a pasta `img/galeria/`.
2. Abra `imagens.json` e adicione um novo bloco ao final da lista `"gallery"`:

```json
{
  "idx": 106,
  "src": "img/galeria/minha_nova_foto.jpg",
  "caption": "Descrição da fotografia",
  "themeId": "p-1",
  "themeCode": "P.1",
  "themeTitle": "Geometria e Luz: A Matemática por trás da Composição Fotográfica",
  "chNum": 0,
  "category": "docente"
}
```

As categorias válidas em `category` são: `"docente"`, `"cap14"`, `"cap67"` e `"turma"`.

## Como visualizar localmente

Por segurança dos navegadores modernos, o carregamento de arquivos `.json` via `fetch()` exige um servidor local simples (ou hospedagem estática como GitHub Pages):

```bash
python3 -m http.server 8000
```

Depois acesse `http://localhost:8000` no navegador. Caso prefira abrir com um único clique sem servidor, utilize o arquivo autossuficiente `arte_e_educacao_matematica_livro_interativo.html`.
