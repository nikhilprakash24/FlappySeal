using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace FlappySeal.EditorTools
{
    /// <summary>
    /// One-time project setup from the menu: portrait orientation, a product name, and a saved scene
    /// in the build list so the project can be built for a phone. Pressing Play works without it.
    /// </summary>
    public static class FlappySealSetup
    {
        const string ScenePath = "Assets/FlappySeal/Main.unity";

        [MenuItem("FlappySeal/Set Up Project")]
        public static void SetUp()
        {
            PlayerSettings.productName = "FlappySeal";
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.Portrait;
            if (!File.Exists(ScenePath))
            {
                if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
                var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
                EditorSceneManager.SaveScene(scene, ScenePath);
            }
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            Debug.Log("FlappySeal: project set up. Press Play to run, or build for iOS from File > Build Settings.");
        }
    }
}
