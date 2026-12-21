import { useEffect } from 'react'
import { Page } from './Layout'
import { CONTACT_EMAIL, LEGAL_UPDATED, SITE_DOMAIN, SITE_NAME } from './site'
import { REPO } from './appRelease'
import './LegalPage.css'

const Email = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
const ext = { target: '_blank', rel: 'noreferrer' }
const GITHUB_PRIVACY = 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement'

function Terms() {
  return (
    <>
      <h1>Terms of Use</h1>
      <p className="lg-updated">Last updated: {LEGAL_UPDATED}</p>

      <p>
        These terms apply to the {SITE_NAME} website at {SITE_DOMAIN} and to the {SITE_NAME} Android app
        (together, the &ldquo;Service&rdquo;). By using the Service you agree to them. If you don&apos;t agree,
        please don&apos;t use the Service.
      </p>

      <h2>1. What the Service does</h2>
      <p>
        {SITE_NAME} is a free Android app that lets you save a copy of a publicly available video, or its audio,
        from supported websites to your phone. The app does all the work on your phone: it connects directly to
        the website the video is on and saves the file to your device. We don&apos;t run a server that handles
        your videos, and we don&apos;t host, store or see any videos you download. The website only describes
        the app and offers it for download.
      </p>

      <h2>2. Who can use it</h2>
      <p>
        You must be at least 16 years old to use the Service. If you are under 18, you may use it only with the
        permission of a parent or guardian.
      </p>

      <h2>3. Acceptable use</h2>
      <p>You may use the Service only for personal, non-commercial purposes, and only to download content that:</p>
      <ul>
        <li>you created or own;</li>
        <li>the owner has given you permission to download; or</li>
        <li>you are otherwise legally allowed to copy, for example because it is in the public domain or under a licence that allows it.</li>
      </ul>
      <p>You must not:</p>
      <ul>
        <li>use the Service to infringe anyone&apos;s copyright or other rights, or to share, sell or publish content you have downloaded without permission;</li>
        <li>use the Service in a way that breaks the law or the terms of service of the website the content comes from;</li>
        <li>use the Service to obtain unlawful, harmful or abusive material; or</li>
        <li>try to disrupt, probe or gain unauthorised access to the website or the systems it runs on.</li>
      </ul>
      <p>
        You are solely responsible for what you download and how you use it. Many websites&apos; terms of service
        do not allow downloading, and copyright law applies to most videos online.
      </p>

      <h2>4. The app</h2>
      <p>
        The app is free and open source, released under the MIT licence; its source code is available on{' '}
        <a href={`https://github.com/${REPO}`} {...ext}>GitHub</a>. It is not on the Google Play
        Store. You install it yourself from the file you download, and your phone will ask you to allow that.
        Only download the app from this website or our GitHub page; we&apos;re not responsible for copies
        obtained anywhere else.
      </p>
      <p>
        To keep working as websites change, the app downloads updates to its download engine (yt-dlp) from
        GitHub from time to time.
      </p>

      <h2>5. Third-party websites</h2>
      <p>
        {SITE_NAME} is not affiliated with, endorsed by or sponsored by YouTube, Google, TikTok, Meta (Facebook,
        Instagram), X (Twitter), LinkedIn, Vimeo or any other website it works with. Their names are used only to
        describe which websites the Service supports. All content belongs to its respective owners, and we
        don&apos;t control or check it.
      </p>
      <p>The app files and download counts are provided through GitHub, which has its own terms.</p>

      <h2>6. Copyright and abuse reports</h2>
      <p>If you own the rights to content and want to report misuse of the Service, email <Email /> with:</p>
      <ul>
        <li>the link(s) to the content concerned;</li>
        <li>details showing you own the rights, or are authorised to act for the owner; and</li>
        <li>how we can contact you.</li>
      </ul>
      <p>
        We will review reports promptly. Because the app runs on people&apos;s own phones and we don&apos;t store
        videos, we can&apos;t remove content from the original website or from anyone&apos;s device; please
        contact that website for that.
      </p>

      <h2>7. Availability and changes</h2>
      <p>
        The Service is free and provided as it is. It may not work with every video, and websites can change in
        ways that stop it working. We may change, suspend or stop offering the app or the website at any time
        and without notice.
      </p>

      <h2>8. No warranty</h2>
      <p>
        To the extent permitted by law, the Service is provided without any warranties or guarantees, whether
        express or implied, including about its availability, accuracy, quality or fitness for a particular purpose.
      </p>

      <h2>9. Limitation of liability</h2>
      <p>
        To the extent permitted by law, we are not liable for any loss or damage arising from your use of, or
        inability to use, the Service. This includes loss of data, effects on your device, mobile data charges,
        or any claim arising from content you download. Nothing in these terms excludes or limits any liability
        that cannot be excluded or limited under applicable law.
      </p>

      <h2>10. Changes to these terms</h2>
      <p>
        We may update these terms from time to time. The date at the top shows when they last changed.
        Continuing to use the Service after a change means you accept the updated terms.
      </p>

      <h2>11. Governing law</h2>
      <p>
        These terms are governed by the laws of the Federal Republic of Nigeria. Any dispute arising from them
        or from your use of the Service is subject to the jurisdiction of the courts of Lagos State, Nigeria.
      </p>

      <h2>12. Contact</h2>
      <p>
        Questions about these terms: <Email />.
      </p>
    </>
  )
}

function Privacy() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="lg-updated">Last updated: {LEGAL_UPDATED}</p>

      <p className="lg-summary">
        <strong>In short:</strong> no accounts, no cookies, no analytics and no ads. The app downloads videos
        directly on your phone, so we never see the links you use or the videos you save.
      </p>

      <h2>1. Who we are</h2>
      <p>
        This policy explains how {SITE_NAME} (the website at {SITE_DOMAIN} and the {SITE_NAME} Android app)
        handles personal data, in line with the Nigeria Data Protection Act 2023 (&ldquo;NDPA&rdquo;). The
        operator of {SITE_NAME}, based in Nigeria, is the data controller. You can contact us at <Email />.
      </p>

      <h2>2. The website</h2>
      <h3>Hosting</h3>
      <p>
        The website is hosted by our hosting provider, DomainKing. Like every website, its server receives your
        IP address, the page you ask for and your browser type when you visit, so that it can send you the
        page. Access logs for this website are turned off, so these details are not stored.
      </p>
      <h3>GitHub</h3>
      <p>
        The app files are stored on GitHub, and the download page asks GitHub for the current version and
        download counts. This means your browser connects directly to GitHub (github.com and its download
        servers) when you open the page or download the app. GitHub receives your IP address and browser
        details and handles them under its own{' '}
        <a href={GITHUB_PRIVACY} {...ext}>privacy statement</a>. GitHub counts how many times each file is
        downloaded; we see only these totals, not who downloaded.
      </p>
      <h3>Stored in your browser</h3>
      <p>
        To avoid asking GitHub on every visit, the page saves the latest version details and download counts in
        your browser&apos;s local storage for 10 minutes. This contains no personal data and never leaves your
        device. We don&apos;t use cookies.
      </p>

      <h2>3. The app</h2>
      <ul>
        <li>
          <strong>Links and videos stay on your phone.</strong> When you paste or share a link, the app connects
          directly from your phone to that website to look up and download the video, and saves the file in
          your Downloads folder. Those websites receive your IP address and handle it under their own privacy
          policies. We never receive the links, the videos or any information about what you download.
        </li>
        <li>
          <strong>Engine updates.</strong> The app checks GitHub from time to time for updates to its download
          engine (yt-dlp), so GitHub receives your phone&apos;s IP address when it does.
        </li>
        <li>
          <strong>Permissions.</strong> The app asks for permission to show notifications, to show download
          progress and let you know when a download finishes. It reads your clipboard only when you tap Paste.
          It has no account, ads or analytics, and doesn&apos;t send us any data.
        </li>
      </ul>

      <h2>4. Emails you send us</h2>
      <p>
        If you email us, for example to report abuse, we keep the email and your address for as long as needed
        to deal with it.
      </p>

      <h2>5. Cookies and tracking</h2>
      <p>
        We don&apos;t use cookies, analytics, advertising or tracking of any kind, and we don&apos;t build a
        profile of you.
      </p>

      <h2>6. Legal basis</h2>
      <p>
        Where we process personal data, such as the technical details our host&apos;s server needs to send you
        the page, or emails you send us, we rely on our legitimate interests in running the website, keeping it
        secure and responding to you, as permitted by section 25 of the NDPA.
      </p>

      <h2>7. Who we share it with</h2>
      <p>
        We don&apos;t sell or share your personal data. Our hosting provider processes data on our behalf to run
        the website. GitHub and the video websites you use receive data directly from your browser or phone, as
        described above, and act under their own privacy policies. We may disclose information if the law
        requires it.
      </p>

      <h2>8. International transfers</h2>
      <p>
        The website&apos;s server is located in South Africa, and GitHub is based in the United States. This
        means some technical data, such as your IP address, is transferred outside Nigeria when you use the
        website. These transfers are kept to the minimum needed to deliver the page and the app, as permitted
        by the NDPA&apos;s rules on cross-border transfers.
      </p>

      <h2>9. Your rights</h2>
      <p>
        Under the NDPA you can ask to access, correct or delete your personal data, to restrict or object to how
        we use it, and to receive a copy of it. Because we keep so little, often we will have nothing to give
        you. To make a request, email <Email />.
      </p>
      <p>
        If you are unhappy with how we handle your data, you can complain to the Nigeria Data Protection
        Commission (NDPC) at{' '}
        <a href="https://ndpc.gov.ng" {...ext}>ndpc.gov.ng</a>.
      </p>

      <h2>10. Children</h2>
      <p>
        The Service is not intended for anyone under 16, and we don&apos;t knowingly collect their data. Users
        aged 16 or 17 may use the Service only with the permission of a parent or guardian, as our Terms of Use
        require.
      </p>

      <h2>11. Changes</h2>
      <p>
        We may update this policy. The date at the top shows when it last changed.
      </p>
    </>
  )
}

const DOCS = {
  terms: { title: 'Terms of Use', Body: Terms },
  privacy: { title: 'Privacy Policy', Body: Privacy },
}

export default function LegalPage({ doc }) {
  const { title, Body } = DOCS[doc]
  useEffect(() => {
    document.title = `${title} – ${SITE_NAME}`
    window.scrollTo(0, 0)
  }, [title])

  return (
    <Page>
      <main className="lg-main">
        <article className="lg-card">
          <Body />
        </article>
      </main>
    </Page>
  )
}
