import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Content, Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

import { TiptapEditorDirective } from './editor.directive';

const createEditor = (): Editor => new Editor({ extensions: [StarterKit] });

const text = (editor: Editor): string => editor.view.state.doc.textContent;

// simulate a user edit. the time is set in the past, so content written next is not grouped into the same undo step
const type = (editor: Editor, value: string): void => {
  const { state, view } = editor;

  view.dispatch(state.tr.insertText(value, state.doc.content.size - 1).setTime(Date.now() - 1000));
};

describe('NgxTiptapDirective: undo history', () => {
  @Component({
    template: `
      @if (show()) {
        <div tiptap [editor]="editor()" [formControl]="control"></div>
      }
    `,
    imports: [ReactiveFormsModule, TiptapEditorDirective],
  })
  class TestComponent {
    readonly editor = signal<Editor | null>(createEditor());
    readonly show = signal(true);
    control = new FormControl<Content>('Hello world!');
  }

  let component: TestComponent;
  let fixture: ComponentFixture<TestComponent>;
  let editor: Editor;

  beforeEach(() => {
    fixture = TestBed.createComponent(TestComponent);
    component = fixture.componentInstance;
    editor = component.editor()!;
  });

  it('should not undo the initial value', () => {
    fixture.detectChanges();
    expect(text(editor)).toBe('Hello world!');

    editor.commands.undo();

    expect(text(editor)).toBe('Hello world!');
    expect(component.control.value).toBe('Hello world!');
    expect(component.control.pristine).toBe(true);
  });

  it('should not undo the value written after an empty initial value', () => {
    component.control.setValue('');
    fixture.detectChanges();

    component.control.setValue('Loaded');
    fixture.detectChanges();

    editor.commands.undo();
    expect(text(editor)).toBe('Loaded');
  });

  it('should not undo values written before the user edits the content', () => {
    fixture.detectChanges();

    component.control.setValue('Hey there!');
    fixture.detectChanges();

    editor.commands.undo();
    expect(text(editor)).toBe('Hey there!');
  });

  it('should undo an user edit back to the initial value', () => {
    fixture.detectChanges();

    type(editor, ' Goodbye!');
    expect(text(editor)).toBe('Hello world! Goodbye!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world!');
  });

  it('should allow undoing values written after the user edits the content', () => {
    fixture.detectChanges();

    type(editor, ' Goodbye!');
    component.control.setValue('Hey there!');
    fixture.detectChanges();
    expect(text(editor)).toBe('Hey there!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world! Goodbye!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world!');
  });

  it('should allow undoing a form reset after the user edits the content', () => {
    fixture.detectChanges();

    type(editor, ' Goodbye!');
    component.control.reset();
    fixture.detectChanges();
    expect(text(editor)).toBe('');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world! Goodbye!');
  });

  it('should allow undoing the first value when the user edited the content before it', () => {
    component.control.setValue(null);
    fixture.detectChanges();

    type(editor, 'Draft');
    component.control.setValue('Loaded');
    fixture.detectChanges();
    expect(text(editor)).toBe('Loaded');

    editor.commands.undo();
    expect(text(editor)).toBe('Draft');
  });

  it('should keep the undo history when the directive is recreated with the same editor', () => {
    fixture.detectChanges();
    type(editor, ' Goodbye!');

    component.show.set(false);
    fixture.detectChanges();
    component.show.set(true);
    fixture.detectChanges();
    expect(text(editor)).toBe('Hello world! Goodbye!');

    // the value written again by the forms api is an undo step
    editor.commands.undo();
    expect(text(editor)).toBe('Hello world! Goodbye!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world!');
  });

  it('should not undo the value written to a new editor', () => {
    fixture.detectChanges();

    component.editor.set(null);
    fixture.detectChanges();

    component.control.setValue('Hey there!');
    fixture.detectChanges();

    const newEditor = createEditor();
    component.editor.set(newEditor);
    fixture.detectChanges();
    expect(text(newEditor)).toBe('Hey there!');

    newEditor.commands.undo();
    expect(text(newEditor)).toBe('Hey there!');
  });
});

describe('NgxTiptapDirective: undo history with element content', () => {
  @Component({
    template: '<div tiptap [editor]="editor" [formControl]="control">Initial content</div>',
    imports: [ReactiveFormsModule, TiptapEditorDirective],
  })
  class TestComponent {
    readonly editor = createEditor();
    control = new FormControl<Content>('Hello world!');
  }

  it('should not undo the form value to the initial element content', () => {
    const fixture = TestBed.createComponent(TestComponent);
    const { editor } = fixture.componentInstance;
    fixture.detectChanges();
    expect(text(editor)).toBe('Hello world!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world!');
  });
});

describe('NgxTiptapDirective: undo history with ngModel', () => {
  @Component({
    template: '<div tiptap [editor]="editor" [(ngModel)]="value"></div>',
    imports: [FormsModule, TiptapEditorDirective],
  })
  class TestComponent {
    readonly editor = createEditor();
    readonly value = signal<Content>('Hello world!');
  }

  it('should not undo the initial value but allow undoing values written after an user edit', async () => {
    const fixture = TestBed.createComponent(TestComponent);
    const { editor, value } = fixture.componentInstance;
    fixture.detectChanges();
    // ngModel writes null first and the model value asynchronously
    await fixture.whenStable();
    expect(text(editor)).toBe('Hello world!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world!');

    type(editor, ' Goodbye!');
    value.set('Hey there!');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(text(editor)).toBe('Hey there!');

    editor.commands.undo();
    expect(text(editor)).toBe('Hello world! Goodbye!');
  });
});
