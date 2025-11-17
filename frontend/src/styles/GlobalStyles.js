import { createGlobalStyle } from 'styled-components';

const GlobalStyles = createGlobalStyle`
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  html {
    font-size: 16px;
    scroll-behavior: smooth;
  }

  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
      'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
      sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    color: ${props => props.theme.text};
    background-color: ${props => props.theme.background};
    line-height: 1.6;
    overflow-x: hidden;
  }

  #root {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  /* Typography */
  h1, h2, h3, h4, h5, h6 {
    font-weight: ${props => props.theme.fontWeight.semibold};
    line-height: 1.3;
    margin-bottom: 0.5em;
  }

  h1 {
    font-size: ${props => props.theme.fontSize['3xl']};
    
    @media (max-width: ${props => props.theme.breakpoints.tablet}) {
      font-size: ${props => props.theme.fontSize['2xl']};
    }
  }

  h2 {
    font-size: ${props => props.theme.fontSize['2xl']};
    
    @media (max-width: ${props => props.theme.breakpoints.tablet}) {
      font-size: ${props => props.theme.fontSize.xl};
    }
  }

  h3 {
    font-size: ${props => props.theme.fontSize.xl};
  }

  h4 {
    font-size: ${props => props.theme.fontSize.lg};
  }

  p {
    margin-bottom: 1em;
    color: ${props => props.theme.textSecondary};
  }

  /* Links */
  a {
    color: ${props => props.theme.primary};
    text-decoration: none;
    transition: color ${props => props.theme.transition.fast};

    &:hover {
      color: ${props => props.theme.primaryDark};
      text-decoration: underline;
    }

    &:focus {
      outline: 2px solid ${props => props.theme.primary};
      outline-offset: 2px;
    }
  }

  /* Buttons */
  button {
    font-family: inherit;
    cursor: pointer;
    border: none;
    background: none;
    padding: 0;
    margin: 0;
    outline: none;

    &:focus-visible {
      outline: 2px solid ${props => props.theme.primary};
      outline-offset: 2px;
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.6;
    }
  }

  /* Form Elements */
  input, textarea, select {
    font-family: inherit;
    font-size: inherit;
    color: inherit;
    background: transparent;
    border: 1px solid ${props => props.theme.border};
    border-radius: ${props => props.theme.borderRadius.medium};
    padding: 0.75rem 1rem;
    transition: all ${props => props.theme.transition.fast};

    &:focus {
      outline: none;
      border-color: ${props => props.theme.primary};
      box-shadow: 0 0 0 3px ${props => props.theme.primary}20;
    }

    &:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    &::placeholder {
      color: ${props => props.theme.textMuted};
    }
  }

  /* Scrollbar Styling */
  ::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }

  ::-webkit-scrollbar-track {
    background: ${props => props.theme.borderLight};
  }

  ::-webkit-scrollbar-thumb {
    background: ${props => props.theme.border};
    border-radius: 4px;

    &:hover {
      background: ${props => props.theme.borderDark};
    }
  }

  /* Selection */
  ::selection {
    background: ${props => props.theme.primary}30;
    color: ${props => props.theme.text};
  }

  /* Focus */
  :focus {
    outline: 2px solid ${props => props.theme.primary};
    outline-offset: 2px;
  }

  /* Images */
  img {
    max-width: 100%;
    height: auto;
    display: block;
  }

  /* Lists */
  ul, ol {
    padding-left: 1.5rem;
    margin-bottom: 1rem;
  }

  li {
    margin-bottom: 0.5rem;
  }

  /* Code */
  code {
    font-family: 'Fira Code', 'Monaco', 'Cascadia Code', 'Roboto Mono', monospace;
    background: ${props => props.theme.borderLight};
    padding: 0.2em 0.4em;
    border-radius: ${props => props.theme.borderRadius.small};
    font-size: 0.875em;
  }

  pre {
    background: ${props => props.theme.borderLight};
    padding: 1rem;
    border-radius: ${props => props.theme.borderRadius.medium};
    overflow-x: auto;
    margin-bottom: 1rem;

    code {
      background: transparent;
      padding: 0;
    }
  }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 1rem;
  }

  th, td {
    text-align: left;
    padding: 0.75rem;
    border-bottom: 1px solid ${props => props.theme.border};
  }

  th {
    font-weight: ${props => props.theme.fontWeight.semibold};
    background: ${props => props.theme.borderLight};
  }

  /* Utility Classes */
  .container {
    width: 100%;
    max-width: 1200px;
    margin: 0 auto;
    padding: 0 1rem;

    @media (min-width: ${props => props.theme.breakpoints.tablet}) {
      padding: 0 2rem;
    }
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .text-center {
    text-align: center;
  }

  .text-left {
    text-align: left;
  }

  .text-right {
    text-align: right;
  }

  .flex {
    display: flex;
  }

  .flex-center {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .flex-between {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .flex-col {
    flex-direction: column;
  }

  .grid {
    display: grid;
  }

  .hidden {
    display: none;
  }

  /* Animations */
  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes slideInUp {
    from {
      transform: translateY(20px);
      opacity: 0;
    }
    to {
      transform: translateY(0);
      opacity: 1;
    }
  }

  @keyframes slideInDown {
    from {
      transform: translateY(-20px);
      opacity: 0;
    }
    to {
      transform: translateY(0);
      opacity: 1;
    }
  }

  @keyframes pulse {
    0%, 100% {
      opacity: 1;
    }
    50% {
      opacity: 0.5;
    }
  }

  .animate-fade-in {
    animation: fadeIn 0.3s ease-in-out;
  }

  .animate-slide-up {
    animation: slideInUp 0.3s ease-out;
  }

  .animate-slide-down {
    animation: slideInDown 0.3s ease-out;
  }

  .animate-pulse {
    animation: pulse 2s infinite;
  }

  /* Loading States */
  .loading {
    position: relative;
    overflow: hidden;

    &::after {
      content: '';
      position: absolute;
      top: 0;
      left: -100%;
      width: 100%;
      height: 100%;
      background: linear-gradient(
        90deg,
        transparent,
        ${props => props.theme.borderLight},
        transparent
      );
      animation: loading 1.5s infinite;
    }
  }

  @keyframes loading {
    0% {
      left: -100%;
    }
    100% {
      left: 100%;
    }
  }

  /* Print Styles */
  @media print {
    * {
      background: transparent !important;
      color: black !important;
      box-shadow: none !important;
      text-shadow: none !important;
    }

    a, a:visited {
      text-decoration: underline;
    }

    pre, blockquote {
      border: 1px solid #999;
      page-break-inside: avoid;
    }

    img {
      page-break-inside: avoid;
    }

    p, h2, h3 {
      orphans: 3;
      widows: 3;
    }

    h2, h3 {
      page-break-after: avoid;
    }
  }

  /* Dark mode support */
  @media (prefers-color-scheme: dark) {
    body {
      color-scheme: dark;
    }
  }

  /* Reduced motion */
  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }
`;

export default GlobalStyles;