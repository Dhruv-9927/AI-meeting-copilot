"""Local-only desktop runner. No database credentials or web server needed."""
import os
os.environ['COPILOT_AI_MODE'] = 'local'
os.environ['HF_HUB_OFFLINE'] = '1'
import json
import threading
import tkinter as tk
from tkinter import filedialog, ttk, messagebox
from tkinter.scrolledtext import ScrolledText
from pathlib import Path
from packages.engine.transcription import transcribe_audio
from packages.engine.intelligence import generate_intelligence
from packages.engine.qa import answer_question, search_terms


def chunks(rows, limit=3550):
    part, size = [], 0
    for row in rows:
        n = len(json.dumps(row, ensure_ascii=False).encode()) + 32
        if n > limit:
            raise ValueError('Segment too long')
        if size + n > limit:
            yield part
            part, size = [], 0
        part.append(row)
        size += n
    if part:
        yield part


def retrieve(rows, question):
    if len(question.encode()) > 400:
        raise ValueError('Shorten question')
    terms = search_terms(question).lower().split(' or ')
    ranked = sorted(rows, key=lambda r: -sum(w in r['text'].lower() for w in terms))
    selected = next(chunks(ranked, 2900), [])
    return sorted(selected, key=lambda r:r['start_ms'])


def timestamp(s):
    m, sec = divmod(s['start_ms']//1000, 60)
    return f'{m:02}:{sec:02}'


def main():
    root = tk.Tk()
    root.title('Meeting Copilot  •  Local')
    root.geometry('880x680')
    shell = ttk.Frame(root, padding=18)
    shell.pack(fill='both',expand=True)
    ttk.Label(shell,text='Meeting Copilot',font=('Segoe UI',20,'bold')).pack(anchor='w')
    ttk.Label(shell,text='ON DEVICE   /   Whisper Small + Qwen 3    •    No cloud fallback').pack(anchor='w')
    state = dict(segments=[], sections=[], answers=[])
    status = tk.StringVar(value='Choose a consented recording. First startup may take several minutes.')
    toolbar=ttk.Frame(shell)
    toolbar.pack(fill='x',pady=10)
    ttk.Label(shell,textvariable=status).pack(anchor='w')
    output=ScrolledText(shell,wrap='word',font=('Segoe UI',11),padx=14,pady=10)
    output.pack(fill='both',expand=True,pady=8)
    output.bind('<Key>',lambda e: None if e.state & 4 and e.keysym.lower()=='c' else 'break')
    question=ttk.Entry(shell,font=('Segoe UI',11))
    question.pack(fill='x',pady=5)
    def append(text):
        output.insert('end',text+'\n')
        output.see('end')
    def finish(message):
        status.set(message)
        for b in buttons: b.configure(state='normal')
    def run(job):
        for b in buttons:b.configure(state='disabled')
        def target():
            try:
                job()
                root.after(0,finish,'Ready. Verify names, deadlines and claims against audio before sharing.')
            except Exception as exc:
                root.after(0,finish,f'{type(exc).__name__}. Check Ollama, audio and model setup. Available results can still be exported.')
        threading.Thread(target=target,daemon=True).start()
    def choose():
        path=filedialog.askopenfilename(filetypes=[('Recording','*.wav *.webm *.mp3 *.m4a *.mp4')])
        if not path or not messagebox.askyesno('Consent','Do you have permission to process this recording locally? This replaces the current in-memory results.'):return
        if Path(path).stat().st_size>25*1024**2:
            status.set('Choose a file up to 25 MiB.')
            return
        output.delete('1.0','end')
        state.update(segments=[],sections=[],answers=[])
        status.set('Transcribing locally…')
        def process():
            rows=transcribe_audio(path)
            if not rows:raise ValueError('Empty recording')
            for i,s in enumerate(rows):s['id']=str(i+1)
            state['segments']=rows
            root.after(0,append,'\n'.join(timestamp(s)+'  '+s['text'] for s in rows))
            parts=list(chunks(rows))
            for index,part in enumerate(parts,1):
                root.after(0,status.set,f'Preparing section {index} of {len(parts)}…')
                result=generate_intelligence(part)
                state['sections'].append(result)
                lines=[f'\nSECTION {index}   /   {timestamp(part[0])}',result['summary']]
                for key in ('decisions','action_items','open_questions'):
                    lines.append('\n'+key.replace('_',' ').upper())
                    for item in result[key]:
                        prefix=''
                        if key=='action_items':
                            prefix=(item['owner_name'] or 'Review owner')+' · '+(item['due_text'] or 'No deadline')+' — '
                        times=', '.join(timestamp(s) for s in part if s['id'] in item['evidence_segment_ids'])
                        lines.append(f"• {prefix}{item['text']}  [{times}]")
                lines.extend(['\nSTATUS UPDATE',result['async_update']])
                root.after(0,append,'\n'.join(lines))
        run(process)
    def ask():
        q=question.get().strip()
        if not q or not state['segments']:return
        status.set('Checking the most relevant transcript excerpts…')
        def answer():
            selected=retrieve(state['segments'],q)
            a=answer_question(q,selected)
            state['answers'].append(dict(question=q,answer=a))
            lines=['\nQ   '+q]
            for claim in a['claims']:
                lines.append(claim['text'])
                lines.extend('  '+timestamp(s)+'  '+s['text'] for s in claim['sources'])
            if not a['claims']:
                lines.append('No verified answer. Check the transcript directly.')
                hits=[s for s in selected if any(term in s['text'].lower() for term in search_terms(q).lower().split(' or '))]
                if hits:
                    lines.append('Keyword matches only')
                    lines.extend(timestamp(s)+'  '+s['text'] for s in hits[:5])
            root.after(0,append,'\n'.join(lines))
        run(answer)
    def save():
        if not state['segments']:return
        dest=filedialog.asksaveasfilename(defaultextension='.json',filetypes=[('JSON','.json')])
        if dest:Path(dest).write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding='utf8')
    buttons=[ttk.Button(toolbar,text='Open recording',command=choose),ttk.Button(toolbar,text='Export JSON',command=save),ttk.Button(shell,text='Ask about this meeting',command=ask)]
    for b in buttons:b.pack(side='left',padx=4)
    root.mainloop()

if __name__=='__main__':main()
