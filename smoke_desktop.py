"""Run the desktop workflow headlessly with one synthetic WAV."""
import json, sys, tempfile
from pathlib import Path
import local_copilot as app

sample=Path(sys.argv[1]).resolve()
assert sample.name=='beta0.wav'
real=app.tk.Tk
stage=0

def step(root):
    global stage
    shell=root.winfo_children()[0]
    toolbar=shell.winfo_children()[2]
    open_button, save_button=toolbar.winfo_children()
    ask=shell.winfo_children()[-1]
    if not open_button.instate(['disabled']):
        if stage==0:
            open_button.invoke()
        elif stage==1:
            shell.winfo_children()[-2].insert(0,'What was decided about the renewal?')
            ask.invoke()
        elif stage==2:
            save_button.invoke()
            root.destroy()
            return
        stage+=1
    root.after(250,step,root)

def window():
    root=real()
    root.withdraw()
    root.after(100,step,root)
    root.after(360000,root.destroy)
    return root

with tempfile.TemporaryDirectory() as temp:
    result=Path(temp)/'test.json'
    app.tk.Tk=window
    app.filedialog.askopenfilename=lambda **kw:str(sample)
    app.messagebox.askyesno=lambda *args:True
    app.filedialog.asksaveasfilename=lambda **kw:str(result)
    app.main()
    data=json.loads(result.read_text(encoding='utf8'))
    assert data['segments'] and data['sections'][0]['action_items']
    assert data['answers'][0]['answer']['claims'][0]['sources']
    print('PASS local WAV to Tk desktop, extraction, cited answer and export')
