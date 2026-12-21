import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

const SITE_URL = process.env.PUBLIC_SITE_URL || 'https://dock2md.pages.dev';

const softwareJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Dock2MD',
  applicationCategory: 'ScientificApplication',
  applicationSubCategory: 'Cheminformatics / Structure-Based Drug Design CLI',
  operatingSystem: 'Linux, Windows (WSL2; experimental native CLI in v0.5.1), macOS (experimental CLI in v0.5.1), Google Colab',
  softwareVersion: '0.5.1',
  license: 'https://opensource.org/licenses/MIT',
  url: SITE_URL,
  codeRepository: 'https://github.com/MUShakibbb/Dock2MD',
  downloadUrl: 'https://github.com/MUShakibbb/Dock2MD/releases/tag/v0.5.1',
  sameAs: [
    'https://github.com/MUShakibbb/Dock2MD',
    'https://doi.org/10.21203/rs.3.rs-11917977/v1',
    'https://doi.org/10.5281/zenodo.24650807',
    'https://doi.org/10.5281/zenodo.24650808',
  ],
  citation: {
    '@type': 'ScholarlyArticle',
    name: 'Dock2MD: a declarative workflow enforcing chemical contracts across molecular docking, interaction triage, molecular dynamics, and dataset export',
    author: {
      '@type': 'Person',
      name: 'Md Misbah Uddin Shakib',
      sameAs: 'https://orcid.org/0009-0007-6921-2211',
    },
    datePublished: '2026-12-01',
    publisher: {
      '@type': 'Organization',
      name: 'Research Square',
    },
    identifier: 'https://doi.org/10.21203/rs.3.rs-11917977/v1',
    url: 'https://doi.org/10.21203/rs.3.rs-11917977/v1',
  },
  description:
    'A modular, auditable open-source Python CLI for structure-based computer-aided drug design: compound acquisition, 5-engine docking, chemistry-preserving ligand & complex reconstruction with realised-geometry stereochemical and explicit-hydrogen gates, PLIP 3.0.0 interaction triage and ranking, ML dataset export, and reproducible GROMACS molecular dynamics.',
  programmingLanguage: 'Python',
  author: {
    '@type': 'Person',
    name: 'Md Misbah Uddin Shakib',
    sameAs: 'https://orcid.org/0009-0007-6921-2211',
    affiliation: {
      '@type': 'Organization',
      name: 'Mawlana Bhashani Science and Technology University',
    },
  },
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
  keywords:
    'Dock2MD, AutoDock Vina, PDBQT to SDF, ligand reconstruction, stereochemical inversion, chiral gate, explicit hydrogen, PLIP interaction ranking, GROMACS molecular dynamics, structure-based drug design, cheminformatics, reproducible MD pipeline',
};

const faqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'How do I convert an AutoDock Vina PDBQT pose to SDF or GROMACS without losing bond orders or flipping stereochemistry?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Use Dock2MD reconstruct-ligand (-d pose.pdbqt -l reference.sdf -o reconstructed.sdf) or dock2md build (-r receptor.pdb -d pose.pdbqt -l reference.sdf --mode md). Dock2MD takes 3D heavy-atom coordinates strictly from the pose and bond orders, formal charges, protonation state, and declared stereocentres strictly from the reference ligand, then verifies realised 3D R/S, E/Z, and explicit-hydrogen geometry before writing.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can Dock2MD analyse and rank docking poses I already generated with Vina, Smina, GNINA, AutoDock4, rDock, Glide, or GOLD?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Dock2MD ships workflow_existing_docking.yaml (dock2md interactions --config workflow_existing_docking.yaml) to read existing docking outputs across 7 engine formats, reconstruct complexes with reference chemistry, run pinned PLIP 3.0.0 interaction profiling, apply AND/OR active-site requirements, and rank candidates without re-docking.',
      },
    },
    {
      '@type': 'Question',
      name: 'Does Dock2MD predict ligand protonation states or pKa automatically?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No, by design. Dock2MD preserves the exact protonation state and formal charge of the reference ligand you supply (-l) so downstream parameterization never silently mutates chemistry. Prepare pH-appropriate microstates upstream before supplying the reference SDF.',
      },
    },
    {
      '@type': 'Question',
      name: 'How can AI coding agents safely invoke Dock2MD in automated pipelines?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Invoke via dock2md or python -m dock2md (never discard main() return values), run dock2md validate-config before compute, and parse the machine-readable DOCK2MD_OUTCOME: line on stderr to separate typed scientific refusals from unexpected crashes.',
      },
    },
  ],
};

export default defineConfig({
  output: 'static',
  site: SITE_URL,
  integrations: [
    starlight({
      title: 'Dock2MD',
      description:
        'Auditable structure-based drug design CLI: chemistry-preserving PDBQT/complex reconstruction, stereochemical & explicit-H gates, PLIP 3.0.0 ranking, and reproducible GROMACS MD.',
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/MUShakibbb/Dock2MD',
        },
      ],
      head: [
        {
          tag: 'link',
          attrs: { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        },
        {
          tag: 'link',
          attrs: { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        },
        {
          tag: 'link',
          attrs: {
            rel: 'stylesheet',
            href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,400;0,500;0,600;1,400&family=IBM+Plex+Sans:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..500&display=swap',
          },
        },
        {
          tag: 'meta',
          attrs: { name: 'keywords', content: 'Dock2MD, PDBQT to SDF, AutoDock Vina to GROMACS, ligand reconstruction, stereochemistry validation, PLIP ranking, cheminformatics CLI, structure-based drug design, reproducible MD' },
        },
        {
          tag: 'meta',
          attrs: { property: 'og:type', content: 'website' },
        },
        {
          tag: 'meta',
          attrs: { property: 'og:site_name', content: 'Dock2MD Documentation & Live Playgrounds' },
        },
        {
          tag: 'link',
          attrs: { rel: 'alternate', type: 'text/plain', title: 'LLM-readable router (llms.txt)', href: '/llms.txt' },
        },
        {
          tag: 'link',
          attrs: { rel: 'alternate', type: 'text/plain', title: 'Complete LLM technical manual (llms-full.txt)', href: '/llms-full.txt' },
        },
        {
          tag: 'script',
          attrs: { type: 'application/ld+json' },
          content: JSON.stringify(softwareJsonLd),
        },
        {
          tag: 'script',
          attrs: { type: 'application/ld+json' },
          content: JSON.stringify(faqJsonLd),
        },
      ],
      customCss: ['./src/styles/custom.css'],
      components: {
        ThemeProvider: './src/components/ThemeProvider.astro',
        ThemeSelect: './src/components/ThemeSelect.astro',
        Header: './src/components/Header.astro',
        Footer: './src/components/Footer.astro',
        PageTitle: './src/components/PageTitle.astro',
      },
      sidebar: [
        {
          label: 'Interactive 3D Playgrounds',
          items: [
            { label: 'Playground Hub', link: '/playground/' },
            { label: '1. Ligand Reconstruction', link: '/playground/reconstruct/' },
            { label: '2. Complex Generation', link: '/playground/complex/' },
            { label: '3. Interactions & Ranking', link: '/playground/existing-docking/' },
          ],
        },
        {
          label: 'Getting Started',
          items: [
            { label: 'Installation', slug: 'getting-started/installation' },
            { label: 'Quick Start', slug: 'getting-started/quickstart' },
          ],
        },
        {
          label: 'Step-by-Step Tutorials',
          items: [
            { label: 'PDBQT to SDF Without Bond/Stereo Loss', slug: 'tutorials/pdbqt-to-sdf-without-bond-loss' },
            { label: 'Docking Pose to GROMACS MD', slug: 'tutorials/docking-to-gromacs-md' },
            { label: 'PLIP Active-Site Filtering & Ranking', slug: 'tutorials/plip-interaction-ranking' },
            { label: 'Using Dock2MD With AI Coding Agents', slug: 'tutorials/ai-agents-and-automation' },
          ],
        },
        {
          label: 'Core Architecture',
          items: [
            { label: 'Authority Separation & Gates', slug: 'concepts/authority-separation' },
            { label: 'Refusal Contracts & Provenance', slug: 'concepts/refusal-contracts' },
            { label: 'Scope & Honest Limits', slug: 'concepts/scope-and-limits' },
          ],
        },
        {
          label: 'Workflow Guides',
          items: [
            { label: 'Ligand Reconstruction', slug: 'workflows/ligand-reconstruction' },
            { label: 'Complex Generation', slug: 'workflows/complex-generation' },
            { label: 'Existing-Docking & PLIP', slug: 'workflows/existing-docking' },
            { label: 'Screening & ML Dataset Export', slug: 'workflows/full-screening' },
            { label: 'Molecular Dynamics & Colab', slug: 'workflows/molecular-dynamics' },
          ],
        },
        {
          label: 'Reference & Comparisons',
          items: [
            { label: 'AI Agent Guide (Single Page)', slug: 'reference/ai-agent-guide' },
            { label: 'CLI Commands (23)', slug: 'reference/cli-commands' },
            { label: 'YAML Templates (13)', slug: 'reference/yaml-templates' },
            { label: 'Tool Comparison & FAQ', slug: 'reference/comparison-and-faq' },
            { label: 'Benchmarks & Citation', slug: 'reference/benchmarks' },
          ],
        },
      ],
    }),
    react(),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
