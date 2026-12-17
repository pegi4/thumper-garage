import subprocess, sys, re
pdf, out = sys.argv[1], sys.argv[2]
n = int(re.search(r'Pages:\s+(\d+)', subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout).group(1))
with open(out, 'w') as f:
    for p in range(1, n+1):
        t = subprocess.run(['pdftotext', '-f', str(p), '-l', str(p), '-layout', pdf, '-'], capture_output=True, text=True).stdout
        labels = re.findall(r'(?<![\d.])(\d{1,2}-\d{1,2})(?![\d.])', t[-600:]+t[:300])
        f.write(f"{p}\t{','.join(dict.fromkeys(labels))}\n")
        with open(out.replace('.tsv', '') + '_pages.txt', 'a') as g:
            g.write(f"\n\n######## PDF PAGE {p} ########\n" + t)
