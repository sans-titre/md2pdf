<?xml version="1.0" encoding="UTF-8"?>
<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- Copyright (c) 2026 Baptiste Laporte -->
<!-- The PDF/X-4 rules (ISO 15930-7) a Tampon PDF could break that veraPDF's
     validation profiles do not see: the page boxes, the trapping key, the
     output intent's embedded profile and the XMP that names PDF/X-4. Read
     from veraPDF's report of the file's features (extract informationDict,
     metadata, outputIntent, iccProfile, page: the embedded profile shows
     only with iccProfile); profile.xml holds the rest. -->
<sch:schema xmlns:sch="http://purl.oclc.org/dsdl/schematron">
  <sch:pattern>
    <sch:rule context="/report/jobs/job/featuresReport">
      <sch:assert test="outputIntents/outputIntent[subtype = 'GTS_PDFX']/destOutputIntent">
        The PDF/X output intent embeds its profile
      </sch:assert>
      <sch:assert test="informationDict/entry[@key = 'Trapped'] = 'True' or informationDict/entry[@key = 'Trapped'] = 'False'">
        The Info dictionary states whether the file is trapped
      </sch:assert>
      <sch:assert test="metadata//*[local-name() = 'GTS_PDFXVersion'] = 'PDF/X-4'">
        The XMP names PDF/X-4
      </sch:assert>
      <sch:assert test="metadata//*[local-name() = 'Trapped'] = informationDict/entry[@key = 'Trapped']">
        The XMP states the trapping as the Info dictionary does
      </sch:assert>
      <sch:assert test="metadata//*[local-name() = 'CreateDate'] or metadata//@*[local-name() = 'CreateDate']">The XMP gives its CreateDate</sch:assert>
      <sch:assert test="metadata//*[local-name() = 'ModifyDate'] or metadata//@*[local-name() = 'ModifyDate']">The XMP gives its ModifyDate</sch:assert>
      <sch:assert test="metadata//*[local-name() = 'MetadataDate'] or metadata//@*[local-name() = 'MetadataDate']">The XMP gives its MetadataDate</sch:assert>
      <sch:assert test="metadata//*[local-name() = 'DocumentID'] or metadata//@*[local-name() = 'DocumentID']">The XMP gives its DocumentID</sch:assert>
      <sch:assert test="metadata//*[local-name() = 'VersionID'] or metadata//@*[local-name() = 'VersionID']">The XMP gives its VersionID</sch:assert>
      <sch:assert test="metadata//*[local-name() = 'title'] or metadata//@*[local-name() = 'title']">The XMP gives its title</sch:assert>
    </sch:rule>
    <!-- Box coordinates: llx, lly the lower left corner, urx, ury the upper right. -->
    <sch:rule context="/report/jobs/job/featuresReport/pages/page">
      <sch:assert test="trimBox">Page <sch:value-of select="@orderNumber"/> has a trim box</sch:assert>
      <sch:assert test="not(bleedBox) or (
          number(bleedBox/@llx) &lt;= number(trimBox/@llx) and number(bleedBox/@lly) &lt;= number(trimBox/@lly)
          and number(bleedBox/@urx) &gt;= number(trimBox/@urx) and number(bleedBox/@ury) &gt;= number(trimBox/@ury))">
        The bleed box of page <sch:value-of select="@orderNumber"/> holds its trim box
      </sch:assert>
      <sch:assert test="not(bleedBox) or (
          number(mediaBox/@llx) &lt;= number(bleedBox/@llx) and number(mediaBox/@lly) &lt;= number(bleedBox/@lly)
          and number(mediaBox/@urx) &gt;= number(bleedBox/@urx) and number(mediaBox/@ury) &gt;= number(bleedBox/@ury))">
        The media box of page <sch:value-of select="@orderNumber"/> holds its bleed box
      </sch:assert>
    </sch:rule>
  </sch:pattern>
</sch:schema>
