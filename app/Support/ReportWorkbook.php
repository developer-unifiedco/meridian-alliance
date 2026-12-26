<?php

namespace App\Support;

use RuntimeException;
use ZipArchive;

final class ReportWorkbook
{
    /** @param list<list<string|int>> $rows */
    public static function write(array $rows): string
    {
        $path = tempnam(sys_get_temp_dir(), 'meridian-report-');
        if ($path === false) {
            throw new RuntimeException('Could not create report file.');
        }

        $archive = new ZipArchive;
        if ($archive->open($path, ZipArchive::OVERWRITE) !== true) {
            unlink($path);
            throw new RuntimeException('Could not open report file.');
        }

        $files = [
            '[Content_Types].xml' => '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
            '_rels/.rels' => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
            'xl/workbook.xml' => '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Country report" sheetId="1" r:id="rId1"/></sheets></workbook>',
            'xl/_rels/workbook.xml.rels' => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
            'xl/worksheets/sheet1.xml' => self::sheet($rows),
        ];

        foreach ($files as $name => $xml) {
            if (! $archive->addFromString($name, '<?xml version="1.0" encoding="UTF-8"?>'.$xml)) {
                $archive->close();
                unlink($path);
                throw new RuntimeException('Could not write report file.');
            }
        }
        if (! $archive->close()) {
            unlink($path);
            throw new RuntimeException('Could not finish report file.');
        }

        return $path;
    }

    private static function sheet(array $rows): string
    {
        $xml = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
        foreach ($rows as $row) {
            $xml .= '<row>';
            foreach ($row as $value) {
                $xml .= is_int($value)
                    ? '<c><v>'.$value.'</v></c>'
                    : '<c t="inlineStr"><is><t xml:space="preserve">'.htmlspecialchars($value, ENT_XML1 | ENT_SUBSTITUTE | ENT_DISALLOWED, 'UTF-8').'</t></is></c>';
            }
            $xml .= '</row>';
        }

        return $xml.'</sheetData></worksheet>';
    }
}
