#importing libraries
import tkinter as tk
import customtkinter as ctk
import os as _os
import sys as _sys
import ctypes as _ctypes

#SCALED VERSION: load the bundled Montserrat font before any window exists so
#it is available to every widget, on any machine (no system install needed).
_font_dir = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "fonts")
if getattr(_sys, "frozen", False):
    _font_dir = _os.path.join(_sys._MEIPASS, "fonts")
if _os.path.isdir(_font_dir):
    for _fname in _os.listdir(_font_dir):
        if _fname.lower().endswith((".ttf", ".otf")):
            _ctypes.windll.gdi32.AddFontResourceExW(
                _os.path.join(_font_dir, _fname), 0x10, 0)  # FR_PRIVATE

#importing modules
from DMLExecutor import dml
from DQLExecutor import dql
from MySQL.TableDescription import table

#creating main window
window = ctk.CTk()

#SCALED VERSION: use Montserrat everywhere (headings, buttons, labels,
#textboxes) via CustomTkinter's default fonts.
_montserrat_ttf = _os.path.join(_font_dir, "Montserrat-Regular.ttf") if _os.path.isdir(_font_dir) else None
if _montserrat_ttf and _os.path.isfile(_montserrat_ttf):
    ctk.FontManager.load_font(_montserrat_ttf)
    _theme_font = ctk.ThemeManager.theme.get("CTkFont")
    if isinstance(_theme_font, dict) and "family" in _theme_font:
        _theme_font["family"] = "Montserrat"

#configure window settings & appearance
window.geometry(f"{window.winfo_screenwidth()}x{window.winfo_screenheight()}+0+0")
window.overrideredirect(True)
ctk.set_appearance_mode("dark")

#SCALED VERSION: layout is proportional so it fits any screen resolution.
window.update_idletasks()
scale = window.winfo_screenwidth() / 1560
ctk.set_widget_scaling(scale if scale > 1 else 1)

#SCALED VERSION: coordinate helpers for raw-pixel placements.
SXQ = window.winfo_screenwidth() / 1560.0
SYQ = window.winfo_screenheight() / 820.0
def sxq(v):
    return int(v * SXQ)
def syq(v):
    return int(v * SYQ)

#fixed parameters
exitx, exity = 1491, 0
returnx, returny, return_text = 1360, 740, "Back [Escape]"
firstx, firsty = 400, 100

#colors
title_bar_color = "#1e1f1c"
main_color = "#272822"
button_color = "#313338"
return_color = "#3c3d3a"

#functions  
def showframe(frame):
    for f in [main_frame, dev_tools, dql_executor, dml_executor, table_description]:
        f.place_forget()
    frame.place(relx = 0, rely = 0.08 if frame != navigation_frame else 0, relwidth = 1, relheight = 0.92 if frame != navigation_frame else 0.08)

    global current_frame
    current_frame = frame
    frame.focus_set()
    
def close_window(event = None):
    window.destroy()

def return_main(event = None):
    showframe(main_frame)

def return_dev_tool_frame(event = None):
    showframe(dev_tools)

def handle_escape(event):
    if current_frame == main_frame:
        close_window()
    elif current_frame == dev_tools:
        return_main()
    elif current_frame == dql_executor or dml_executor or table_description:
        return_dev_tool_frame()

#frames
navigation_frame = ctk.CTkFrame(window, fg_color = title_bar_color)
navigation_frame.place(relx = 0, rely = 0, relwidth = 1, relheight = 0.08)

main_frame = ctk.CTkFrame(window, fg_color = main_color)
main_frame.place(relx = 0, rely = 0.08, relwidth = 1, relheight = 0.92)

dev_tools = ctk.CTkFrame(window)
dql_executor = ctk.CTkFrame(window)
dml_executor = ctk.CTkFrame(window)
table_description = ctk.CTkFrame(window)

#buttons
#navigation - main buttons
dev_tool_button = ctk.CTkButton(navigation_frame, text = "Dev tools", command = lambda:showframe(dev_tools), fg_color=button_color, hover_color = return_color)
dev_tool_button.place(x = sxq(500), y = syq(35))

#navigation - exit button
exit_button = ctk.CTkButton(navigation_frame, text = "✖", command = close_window, fg_color = title_bar_color, hover_color = "#FF0000", width = 45, height = 33)
exit_button.place(x = sxq(exitx), y = syq(exity))

#dev tools - main buttons
dml_executor_button = ctk.CTkButton(dev_tools, text = "DML Executor", command = lambda:showframe(dml_executor), fg_color=button_color, hover_color = return_color)
dql_executor_button = ctk.CTkButton(dev_tools, text = "DQL Executor", command = lambda:showframe(dql_executor), fg_color=button_color, hover_color = return_color)
table_description_button = ctk.CTkButton(dev_tools, text = "Table Description", command = lambda:showframe(table_description), fg_color=button_color, hover_color = return_color)

dml_executor_button.place(x = sxq(firstx), y = syq(firsty))
dql_executor_button.place(x = sxq(firstx + 300), y = syq(firsty))
table_description_button.place(x = sxq(firstx + 600), y = syq(firsty))

#dev tools - back buttons
back_dev_tool_button = ctk.CTkButton(dev_tools, text = return_text, command = lambda:showframe(main_frame), fg_color=button_color, hover_color = return_color)
back_dql_executor_button = ctk.CTkButton(dql_executor, text = return_text, command = lambda:showframe(dev_tools), fg_color=button_color, hover_color = return_color)
back_dml_exectuor_button = ctk.CTkButton(dml_executor, text = return_text, command = lambda:showframe(dev_tools), fg_color=button_color, hover_color = return_color)
back_table_description_button = ctk.CTkButton(table_description, text = return_text, command = lambda:showframe(dev_tools), fg_color=button_color, hover_color = return_color)

back_dev_tool_button.place(x = sxq(returnx), y = syq(returny))
back_dql_executor_button.place(x = sxq(returnx), y = syq(returny))
back_dml_exectuor_button.place(x = sxq(returnx), y = syq(returny))
back_table_description_button.place(x = sxq(returnx), y = syq(returny))

#calling module file
dml(dml_executor)
dql(dql_executor)
table(table_description)

#set current frame
current_frame = main_frame

#key bindings
window.bind('<Escape>', handle_escape)

#run event controller
window.mainloop()