# What turns LaTeX into a PDF. It is TeX Live as Debian ships it, which has what
# most documents use: fonts, icons, tables, drawings and bibliographies.
FROM debian:trixie-slim

RUN apt-get update \
  && apt-get install --yes --no-install-recommends \
    biber \
    fontconfig \
    fonts-lmodern \
    fonts-texgyre \
    latexmk \
    lmodern \
    texlive-bibtex-extra \
    texlive-fonts-extra \
    texlive-fonts-recommended \
    texlive-latex-extra \
    texlive-latex-recommended \
    texlive-luatex \
    texlive-pictures \
    texlive-science \
    texlive-xetex \
  && rm -rf /var/lib/apt/lists/* \
  && for number in 1 2 3 4; do \
    useradd --no-create-home --home-dir /nonexistent "latex$number"; \
  done

COPY fonts.conf /etc/fonts/conf.d/09-texlive.conf
COPY --chmod=755 make-pdf /usr/local/bin/

# Finding all fonts takes longer than most documents, so it is done once. So is
# reading the usual ones, which LuaTeX does for a first document. The setting
# keeps it from writing to a folder of the system that only root can use.
COPY warm.tex /tmp/
RUN export HOME=/opt/latex-home TEXMFCACHE=/opt/latex-home/.texlive2025/texmf-var \
  && mkdir "$HOME" \
  && luaotfload-tool --update --quiet \
  && lualatex -output-directory=/tmp /tmp/warm.tex > /dev/null \
  && chmod -R a+rX "$HOME" \
  && rm /tmp/warm.* \
  && fc-cache --system-only

# The Worker names another one for each document that is made at the same time.
USER nobody

# It only waits. The Worker runs make-pdf in it for each document.
CMD ["sleep", "infinity"]
