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
  && useradd --create-home --uid 1000 latex

COPY fonts.conf /etc/fonts/conf.d/09-texlive.conf
COPY --chmod=755 make-pdf /usr/local/bin/

USER latex
# Finding all fonts takes longer than most documents, so it is done once.
RUN luaotfload-tool --update --quiet && fc-cache

# It only waits. The Worker runs make-pdf in it for each document.
CMD ["sleep", "infinity"]
