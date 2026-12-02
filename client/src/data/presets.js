export const JOB_PRESETS = [
  {
    id: 'fullstack-sr',
    title: 'Senior Full-Stack Engineer (React & Node.js)',
    description: `Role Overview:
We are seeking a Senior Full-Stack Engineer with 5+ years of experience building scalable web applications.

Key Responsibilities:
- Design and build responsive frontend architectures using React, TypeScript, and modern state management.
- Develop secure, high-throughput REST and GraphQL APIs using Node.js, Express, and PostgreSQL/MongoDB.
- Architect cloud infrastructure, CI/CD pipelines, and microservices on AWS or GCP.
- Mentor junior engineers and collaborate with product managers.

Requirements:
- 5+ years professional full-stack development experience.
- Strong proficiency in JavaScript/TypeScript, React, Node.js, and SQL/NoSQL databases.
- Experience with Docker, Kubernetes, and automated testing (Jest, Cypress).
- Solid understanding of system design, performance optimization, and web security.`,
  },
  {
    id: 'ai-engineer',
    title: 'Lead AI / LLM Systems Engineer',
    description: `Role Overview:
We are looking for a Lead AI Systems Engineer to build production-grade LLM applications, agentic workflows, and semantic search pipelines.

Key Responsibilities:
- Design, benchmark, and deploy LLM applications using Gemini, OpenAI, LangChain, and vector databases (Pinecone, Qdrant, Chroma).
- Build robust RAG (Retrieval-Augmented Generation) architectures and fine-tuning pipelines.
- Implement streaming APIs, prompt engineering frameworks, and evaluation benchmarks.
- Optimize inference latency, token economics, and response accuracy.

Requirements:
- 4+ years software engineering with 2+ years specialized in AI/ML or LLM systems.
- Deep expertise in Python, PyTorch/TensorFlow, Transformers, embeddings, and vector stores.
- Familiarity with Node.js/TypeScript backend services for LLM orchestration.
- Experience building production RAG systems with rerankers and hybrid search.`,
  },
  {
    id: 'cloud-devops',
    title: 'Senior DevOps & Cloud Infrastructure Architect',
    description: `Role Overview:
We are seeking a Senior DevOps Engineer to lead our cloud infrastructure, automation, and reliability engineering.

Key Responsibilities:
- Manage multi-region Kubernetes clusters on AWS/GCP with Terraform and Helm.
- Build reliable CI/CD pipelines with GitHub Actions, ArgoCD, and Docker.
- Implement observability stacks (Prometheus, Grafana, OpenTelemetry, Datadog).
- Drive security compliance, zero-trust networking, and disaster recovery.

Requirements:
- 5+ years hands-on experience in DevOps/SRE roles.
- Expert knowledge of Terraform, Kubernetes, AWS/GCP, Docker, and Linux internals.
- Proven experience with infrastructure monitoring, SLI/SLO tracking, and incident response.`,
  },
  {
    id: 'ui-engineer',
    title: 'Senior Product Designer & UI Engineer',
    description: `Role Overview:
Seeking a hybrid UI/UX Designer and Frontend Engineer to design and build world-class user experiences.

Key Responsibilities:
- Create design systems, component libraries, and interactive prototypes in Figma.
- Implement pixel-perfect, accessible (WCAG AAA) web interfaces using React, CSS, and animations.
- Conduct user research, usability testing, and UX audits.

Requirements:
- 4+ years experience combining Figma product design with React frontend engineering.
- Deep mastery of modern CSS, micro-interactions, responsive design, and web typography.
- Strong portfolio demonstrating both visual aesthetics and clean code.`,
  },
];

export const SAMPLE_CANDIDATES = [
  {
    _id: 'sample-1',
    fileName: 'alex_chen_senior_fullstack.pdf',
    name: 'Alex Chen',
    email: 'alex.chen@example.com',
    phone: '+1 (415) 890-1234',
    skills: ['React', 'TypeScript', 'Node.js', 'Express', 'PostgreSQL', 'MongoDB', 'Docker', 'AWS', 'GraphQL', 'Jest', 'Redis', 'TailwindCSS'],
    experience: [
      {
        company: 'Veloce Technologies',
        role: 'Staff Full-Stack Engineer',
        duration: '2021 – Present (3.5 yrs)',
        description: 'Led architecture of real-time collaboration platform serving 2M MAU. Scaled Node.js microservices handling 45k req/sec with PostgreSQL read replicas and Redis caching. Mentored team of 8 engineers.',
      },
      {
        company: 'Nexus Software',
        role: 'Senior Frontend Developer',
        duration: '2018 – 2021 (3 yrs)',
        description: 'Engineered responsive design system in React/TypeScript adopted across 14 product squads. Reduced bundle size by 42% and improved Core Web Vitals to 98+ score.',
      },
    ],
    education: [
      {
        degree: 'B.S. in Computer Science',
        institution: 'University of California, Berkeley',
        year: '2018',
      },
    ],
    summary: 'Seasoned full-stack engineer with 6+ years designing high-throughput web systems in React, Node.js, and cloud architectures.',
    ocrUsed: false,
    rawText: 'Alex Chen\nalex.chen@example.com\nStaff Full-Stack Engineer with 6+ years experience in React, TypeScript, Node.js, PostgreSQL, AWS...',
  },
  {
    _id: 'sample-2',
    fileName: 'dr_sarah_patel_ai_specialist.pdf',
    name: 'Dr. Sarah Patel',
    email: 'sarah.patel@example.org',
    phone: '+1 (650) 441-9876',
    skills: ['Python', 'PyTorch', 'Gemini API', 'LangChain', 'Vector DBs (Pinecone, Chroma)', 'RAG Pipelines', 'Transformers', 'FastAPI', 'Node.js', 'Docker', 'Kubernetes'],
    experience: [
      {
        company: 'Cognitive AI Research',
        role: 'Lead Applied AI Engineer',
        duration: '2022 – Present (2.5 yrs)',
        description: 'Built enterprise multi-agent RAG workflow with hybrid vector search and rerankers. Decreased LLM hallucinations by 68% and optimized token usage by 35%.',
      },
      {
        company: 'DeepData Systems',
        role: 'Machine Learning Scientist',
        duration: '2019 – 2022 (3 yrs)',
        description: 'Fine-tuned domain-specific transformer models for biomedical entity extraction. Published 3 IEEE papers on semantic embeddings.',
      },
    ],
    education: [
      {
        degree: 'Ph.D. in Artificial Intelligence & NLP',
        institution: 'Stanford University',
        year: '2019',
      },
    ],
    summary: 'Lead AI & LLM Systems Engineer with deep expertise in production RAG systems, transformer architectures, and scalable agentic pipelines.',
    ocrUsed: false,
    rawText: 'Dr. Sarah Patel\nsarah.patel@example.org\nLead Applied AI Engineer with Ph.D. from Stanford. Specialised in LLM agents, RAG, PyTorch...',
  },
  {
    _id: 'sample-3',
    fileName: 'marcus_vance_devops_scanned.pdf',
    name: 'Marcus Vance',
    email: 'marcus.vance@example.net',
    phone: '+1 (206) 778-9012',
    skills: ['Kubernetes', 'Terraform', 'AWS', 'GCP', 'Docker', 'CI/CD', 'GitHub Actions', 'ArgoCD', 'Prometheus', 'Grafana', 'Python', 'Bash'],
    experience: [
      {
        company: 'Apex Cloud Solutions',
        role: 'Senior Cloud DevOps Architect',
        duration: '2020 – Present (4 yrs)',
        description: 'Architected multi-region EKS Kubernetes infrastructure supporting 99.99% SLA. Automated end-to-end Terraform modules and GitOps continuous delivery with ArgoCD.',
      },
      {
        company: 'Horizon Media',
        role: 'Site Reliability Engineer',
        duration: '2017 – 2020 (3 yrs)',
        description: 'Implemented full observability stack with OpenTelemetry, Prometheus, and Grafana. Reduced MTTR by 55% across 40 microservices.',
      },
    ],
    education: [
      {
        degree: 'B.Eng. in Software Engineering',
        institution: 'University of Washington',
        year: '2017',
      },
    ],
    summary: 'DevOps & SRE Specialist with 7+ years managing enterprise Kubernetes clusters, Terraform infrastructure, and zero-downtime CI/CD pipelines.',
    ocrUsed: true, // Scanned document simulation
    rawText: 'Marcus Vance\nSenior Cloud DevOps Architect. Certified Kubernetes Administrator (CKA). AWS Solutions Architect Professional...',
  },
  {
    _id: 'sample-4',
    fileName: 'emily_zhao_junior_frontend.pdf',
    name: 'Emily Zhao',
    email: 'emily.zhao@example.com',
    phone: '+1 (312) 555-0199',
    skills: ['HTML5', 'CSS3', 'JavaScript', 'React (Basics)', 'Git', 'Figma', 'Responsive Design'],
    experience: [
      {
        company: 'Digital Spark Agency',
        role: 'Junior Frontend Developer (Intern & Associate)',
        duration: '2023 – 2024 (1 yr)',
        description: 'Built promotional landing pages and marketing micro-sites using HTML, CSS, and basic React components. Fixed minor UI bugs and responsive layout issues.',
      },
    ],
    education: [
      {
        degree: 'B.A. in Digital Media & Web Design',
        institution: 'Northwestern University',
        year: '2023',
      },
    ],
    summary: 'Enthusiastic junior web developer with 1 year experience building frontend landing pages and UI components in HTML, CSS, and React.',
    ocrUsed: false,
    rawText: 'Emily Zhao\nemily.zhao@example.com\nJunior Frontend Developer with 1 year agency experience...',
  },
  {
    _id: 'sample-5',
    fileName: 'alexander_chen_alternate_profile.pdf',
    name: 'Alexander C. Chen',
    email: 'alexander.chen@example.com',
    phone: '+1 (415) 890-1234',
    skills: ['React', 'TypeScript', 'Node.js', 'Express', 'PostgreSQL', 'MongoDB', 'Docker', 'AWS', 'GraphQL', 'Redis'],
    experience: [
      {
        company: 'Veloce Technologies',
        role: 'Senior / Staff Full-Stack Software Engineer',
        duration: '2021 – Present (3.5 yrs)',
        description: 'Led architecture of real-time collaboration platform serving 2M MAU. Scaled Node.js microservices handling 45k req/sec with PostgreSQL read replicas and Redis caching.',
      },
      {
        company: 'Nexus Software Inc.',
        role: 'Senior Frontend Developer',
        duration: '2018 – 2021 (3 yrs)',
        description: 'Engineered responsive design system in React/TypeScript. Reduced bundle size by 40% and improved Core Web Vitals.',
      },
    ],
    education: [
      {
        degree: 'B.S. Computer Science',
        institution: 'UC Berkeley',
        year: '2018',
      },
    ],
    summary: 'Full-stack software engineer with 6+ years designing web systems using React, Node.js, and cloud architectures.',
    ocrUsed: false,
    rawText: 'Alexander C. Chen\nalexander.chen@example.com\nStaff Full-Stack Software Engineer with 6+ years experience in React, TypeScript, Node.js...',
  },
];
